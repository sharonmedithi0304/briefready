import os
import sqlite3
import time
import uuid
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import FastAPI, Header, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from . import threads as th
from .changes import compare as compare_versions
from .companion import ask as companion_ask
from .engine import analyze, rescore
from .radar import radar as run_radar
from .extract import ExtractionError, configured_models, gemini_with_meta, keywords
from .rules import CATEGORIES, COMPOUND_RISK_RULES, VAGUE_TERMS
from .verify import find_all_spans


def _load_dotenv() -> None:
    """Load backend/.env if present without overriding existing environment variables."""
    env_path = Path(__file__).resolve().parent.parent / ".env"
    if not env_path.is_file():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key:
            os.environ.setdefault(key, value)


_load_dotenv()

LIMIT, WINDOW = 10, 60
hits: dict[str, deque] = defaultdict(deque)

_WARNINGS = {
    "auth_error": "AI key was rejected, so basic keyword rules ran instead. Check GEMINI_API_KEY.",
    "model_not_found": "Configured AI model was unavailable, so basic keyword rules ran instead.",
    "rate_limited": "AI rate limit was reached, so basic keyword rules ran instead. Try again shortly.",
    "timeout": "AI timed out, so basic keyword rules ran instead.",
    "safety_blocked": "AI declined to process the text, so basic keyword rules ran instead.",
}
_DEFAULT_WARNING = "AI is unavailable, so only basic keyword rules ran. Results may be incomplete."


@asynccontextmanager
async def lifespan(app_instance: FastAPI):
    app_instance.state.http_client = httpx.AsyncClient(
        timeout=httpx.Timeout(connect=3.5, read=12.0, write=4.0, pool=3.5),
        limits=httpx.Limits(max_connections=20, max_keepalive_connections=10),
    )
    try:
        yield
    finally:
        await app_instance.state.http_client.aclose()
        app_instance.state.http_client = None


app = FastAPI(title="BriefReady API", version="1.1.0", lifespan=lifespan)

_allowed_origins = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins or ["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-Owner-Key"],
    expose_headers=["X-Request-Id", "X-Process-Time-Ms", "X-RateLimit-Limit", "X-RateLimit-Remaining", "Retry-After"],
)


@app.middleware("http")
async def request_context(request: Request, call_next):
    request_id = request.headers.get("X-Request-Id") or uuid.uuid4().hex[:12]
    started = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = round((time.perf_counter() - started) * 1000, 1)
    response.headers["X-Request-Id"] = request_id
    response.headers["X-Process-Time-Ms"] = str(elapsed_ms)
    return response


class Request_(BaseModel):
    text: str = Field(min_length=10, max_length=5000)


class Check(BaseModel):
    text: str = Field(min_length=1, max_length=5000)
    quote: str = Field(min_length=1, max_length=300)
    include_all: bool = False


class RiskReviewRequest(BaseModel):
    points: list[dict] = Field(min_length=1, max_length=50)
    text: str = Field(default="", max_length=5000)


def _client_key(request: Request, prefix: str = "") -> str:
    host = request.client.host if request.client else "unknown"
    return f"{prefix}{host}"


def throttle(who: str, limit: int = LIMIT) -> int:
    """Enforce sliding-window rate limit and return remaining quota."""
    now = time.monotonic()
    # Prune stale keys periodically so long-lived processes don't accumulate empty buckets.
    if len(hits) > 1000:
        stale = [k for k, q in hits.items() if not q or now - q[-1] > WINDOW]
        for k in stale:
            del hits[k]

    queue = hits[who]
    while queue and now - queue[0] > WINDOW:
        queue.popleft()
    if len(queue) >= limit:
        retry_after = max(1, int(WINDOW - (now - queue[0])) + 1)
        raise HTTPException(
            status_code=429,
            detail="Too many requests. Wait a minute and try again.",
            headers={"Retry-After": str(retry_after)},
        )
    queue.append(now)
    return max(0, limit - len(queue))


@app.get("/api/health")
def health():
    ai_enabled = bool((os.getenv("GEMINI_API_KEY") or "").strip())
    models = configured_models()
    return {
        "ok": True,
        "ai": ai_enabled,
        "ai_configured": ai_enabled,
        "model": models[0],
        "fallback_models": models[1:],
        "categories": len(CATEGORIES),
        "version": app.version,
    }


@app.get("/api/rubric")
def rubric():
    """Expose deterministic scoring rubric, categories, and compound risk rules."""
    return {
        "categories": [
            {
                "id": cid,
                "title": title,
                "default_scores": dict(zip(("scope", "unverifiable", "pricing"), scores)),
                "default_question": question,
            }
            for cid, (title, scores, question) in CATEGORIES.items()
        ],
        "thresholds": {"High": ">= 7", "Medium": "5-6", "Low": "<= 4"},
        "vague_term_count": len(VAGUE_TERMS),
        "compound_risk_rules": COMPOUND_RISK_RULES,
    }


@app.post("/api/analyze")
async def run(body: Request_, request: Request, response: Response):
    remaining = throttle(_client_key(request))
    response.headers["X-RateLimit-Limit"] = str(LIMIT)
    response.headers["X-RateLimit-Remaining"] = str(remaining)

    if len(body.text.strip()) < 10:
        raise HTTPException(422, "Paste a longer request.")

    key = (os.getenv("GEMINI_API_KEY") or "").strip()
    mode, warning, candidates = "ai", None, []
    started = time.perf_counter()
    api_meta = {
        "mode": "ai",
        "model": None,
        "fallback_used": False,
        "cached": False,
        "attempts": 0,
        "latency_ms": 0,
        "error_code": None,
        "candidates_received": 0,
        "candidates_verified": 0,
    }

    if key:
        try:
            shared_client = getattr(app.state, "http_client", None)
            extraction = await gemini_with_meta(body.text, key, shared_client)
            candidates = extraction["candidates"]
            api_meta.update(
                {
                    "model": extraction["model"],
                    "fallback_used": extraction["fallback_used"],
                    "cached": extraction.get("cached", False),
                    "attempts": extraction["attempts"],
                    "latency_ms": extraction["latency_ms"],
                }
            )
        except ExtractionError as err:
            mode = "rules"
            warning = _WARNINGS.get(err.code, _DEFAULT_WARNING)
            api_meta["error_code"] = err.code
            api_meta["fallback_used"] = True
    else:
        mode = "rules"
        warning = "No AI key configured, so only basic keyword rules ran."
        api_meta["error_code"] = "no_api_key"

    if mode == "rules":
        candidates = keywords(body.text)
        api_meta["mode"] = "rules"
        api_meta["model"] = "keywords"
        api_meta["latency_ms"] = round((time.perf_counter() - started) * 1000)

    analysis = analyze(body.text, candidates)
    verified_quotes = sum(len(p["quotes"]) for p in analysis["points"] if p["status"] != "missing")
    api_meta["candidates_received"] = len(candidates)
    api_meta["candidates_verified"] = verified_quotes

    return {**analysis, "radar": run_radar(body.text), "mode": mode, "warning": warning, "api_meta": api_meta}


@app.post("/api/verify")
def check(body: Check, request: Request, response: Response):
    """Runs a user-typed quote through the same checker the analysis uses."""
    remaining = throttle(_client_key(request, "verify:"), 60)
    response.headers["X-RateLimit-Limit"] = "60"
    response.headers["X-RateLimit-Remaining"] = str(remaining)

    spans = find_all_spans(body.text, body.quote)
    first = spans[0] if spans else None
    payload: dict = {"found": first is not None, "match": body.text[first[0]:first[1]] if first else None}
    if body.include_all:
        payload["count"] = len(spans)
        payload["spans"] = [list(s) for s in spans]
    return payload


@app.post("/api/risk-review")
def risk_review(body: RiskReviewRequest, request: Request, response: Response):
    """Recompute risk intelligence after the user edits statuses or answers."""
    remaining = throttle(_client_key(request, "review:"), 60)
    response.headers["X-RateLimit-Limit"] = "60"
    response.headers["X-RateLimit-Remaining"] = str(remaining)
    return rescore(body.points, body.text)


class CompanionTurn(BaseModel):
    role: str = Field(default="user", max_length=8)
    text: str = Field(default="", max_length=400)


class CompanionRequest(BaseModel):
    question: str = Field(min_length=2, max_length=400)
    context: dict = Field(default_factory=dict)
    history: list[CompanionTurn] = Field(default_factory=list, max_length=12)


@app.post("/api/companion")
async def companion(body: CompanionRequest, request: Request, response: Response):
    """Scout's typed Q&A. The key never leaves the server; without one the client shows local explanations."""
    remaining = throttle(_client_key(request, "companion:"), 30)
    response.headers["X-RateLimit-Remaining"] = str(remaining)
    key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not key:
        return {"mode": "offline", "model": None, "answer": None}
    shared_client = getattr(request.app.state, "http_client", None) or httpx.AsyncClient()
    return await companion_ask(body.question, body.context, [t.model_dump() for t in body.history], key, shared_client)


class VersionsRequest(BaseModel):
    before: str = Field(min_length=3, max_length=5000)
    after: str = Field(min_length=3, max_length=5000)


@app.post("/api/radar")
def radar_endpoint(body: Request_, request: Request, response: Response):
    remaining = throttle(_client_key(request, "radar:"), 60)
    response.headers["X-RateLimit-Remaining"] = str(remaining)
    return run_radar(body.text)


@app.post("/api/compare-versions")
def compare_endpoint(body: VersionsRequest, request: Request, response: Response):
    """Flag budget, deadline, size and feature changes between an earlier and a later message."""
    remaining = throttle(_client_key(request, "versions:"), 60)
    response.headers["X-RateLimit-Remaining"] = str(remaining)
    return compare_versions(body.before, body.after)


class QuestionIn(BaseModel):
    id: str = Field(default="", max_length=40)
    category: str = Field(default="", max_length=40)
    question: str = Field(min_length=3, max_length=300)


class ThreadCreate(BaseModel):
    title: str = Field(default="", max_length=80)
    source: str = Field(min_length=10, max_length=5000)
    questions: list[QuestionIn] = Field(min_length=1, max_length=th.MAX_QUESTIONS)


class AnswerIn(BaseModel):
    qid: str = Field(min_length=1, max_length=40)
    text: str = Field(max_length=th.MAX_ANSWER)


class AnswersSubmit(BaseModel):
    answers: list[AnswerIn] = Field(min_length=1, max_length=th.MAX_QUESTIONS)


def _thread_or_404(tid: str) -> dict:
    try:
        thread = th.store().get(tid)
    except (httpx.HTTPError, sqlite3.Error, OSError, ValueError):
        raise HTTPException(503, "Storage is unavailable right now. Try again shortly.")
    if not thread:
        raise HTTPException(404, "This link is not valid or has expired.")
    return thread


@app.post("/api/threads")
def create_thread(body: ThreadCreate, request: Request):
    throttle(_client_key(request, "thread-new:"), 20)
    questions = th.clean_questions([q.model_dump() for q in body.questions])
    if not questions:
        raise HTTPException(422, "Add at least one question.")
    tid, owner_key = th.new_tokens()
    try:
        expires = th.store().create(tid, owner_key, body.title.strip(), body.source, questions)
    except (httpx.HTTPError, sqlite3.Error, OSError, ValueError):
        raise HTTPException(503, "Storage is unavailable right now. Try again shortly.")
    return {"id": tid, "owner_key": owner_key, "expires_at": expires, "durable": th.store().durable, "questions": questions}


@app.get("/api/threads/{tid}")
def client_view(tid: str, request: Request):
    """What the client sees: the questions and their own earlier answers. Never the owner key or the request text."""
    throttle(_client_key(request, "thread-get:"), 60)
    thread = _thread_or_404(tid)
    return {"id": tid, "title": thread["title"], "questions": thread["questions"], "answers": thread["answers"], "expires_at": thread["expires_at"]}


@app.post("/api/threads/{tid}/answers")
def submit_answers(tid: str, body: AnswersSubmit, request: Request):
    throttle(_client_key(request, "thread-ans:"), 30)
    thread = _thread_or_404(tid)
    valid = {q["id"] for q in thread["questions"]}
    answers = dict(thread["answers"])
    for a in body.answers:
        if a.qid not in valid:
            raise HTTPException(422, "Unknown question.")
        text = a.text.strip()
        if text:
            answers[a.qid] = {"text": text, "at": time.time()}
        else:
            answers.pop(a.qid, None)
    try:
        th.store().save_answers(tid, answers)
    except (httpx.HTTPError, sqlite3.Error, OSError, ValueError):
        raise HTTPException(503, "Storage is unavailable right now. Try again shortly.")
    state = th.answer_state([q["id"] for q in thread["questions"]], answers)
    return {"saved": True, "state": state}


@app.get("/api/threads/{tid}/owner")
def owner_view(tid: str, request: Request, key: str = Header(default="", alias="X-Owner-Key")):
    throttle(_client_key(request, "thread-owner:"), 60)
    thread = _thread_or_404(tid)
    if not th.owner_ok(thread, key):
        raise HTTPException(404, "This link is not valid or has expired.")
    ids = [q["id"] for q in thread["questions"]]
    state = th.answer_state(ids, thread["answers"])
    reply = "\n".join(thread["answers"][q["id"]]["text"] for q in thread["questions"] if state[q["id"]] == "answered")
    return {"id": tid, "title": thread["title"], "source": thread["source"], "questions": thread["questions"], "answers": thread["answers"],
            "state": state, "reply_text": reply, "counts": {"answered": list(state.values()).count("answered"), "hedged": list(state.values()).count("hedged"), "open": list(state.values()).count("open")},
            "updated_at": thread["updated_at"], "expires_at": thread["expires_at"]}
