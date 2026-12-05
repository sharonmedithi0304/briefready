import os
import time
from collections import defaultdict, deque

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .engine import analyze
from .extract import ExtractionError, gemini, keywords
from .verify import find_span

app = FastAPI(title="BriefReady API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("ALLOWED_ORIGINS", "http://localhost:5173").split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)
LIMIT, WINDOW = 10, 60
hits: dict[str, deque] = defaultdict(deque)


class Request_(BaseModel):
    text: str = Field(min_length=10, max_length=5000)


class Check(BaseModel):
    text: str = Field(min_length=1, max_length=5000)
    quote: str = Field(min_length=1, max_length=300)


def throttle(who: str, limit: int = LIMIT) -> None:
    now = time.monotonic()
    queue = hits[who]
    while queue and now - queue[0] > WINDOW:
        queue.popleft()
    if len(queue) >= limit:
        raise HTTPException(429, "Too many requests. Wait a minute and try again.")
    queue.append(now)


@app.get("/api/health")
def health():
    return {"ok": True, "ai": bool(os.getenv("GEMINI_API_KEY"))}


@app.post("/api/analyze")
async def run(body: Request_, request: Request):
    throttle(request.client.host if request.client else "unknown")
    if len(body.text.strip()) < 10:
        raise HTTPException(422, "Paste a longer request.")
    key = os.getenv("GEMINI_API_KEY")
    mode, warning, candidates = "ai", None, []
    if key:
        try:
            candidates = await gemini(body.text, key)
        except ExtractionError:
            mode, warning = "rules", "AI is unavailable, so only basic keyword rules ran. Results may be incomplete."
    else:
        mode, warning = "rules", "No AI key configured, so only basic keyword rules ran."
    if mode == "rules":
        candidates = keywords(body.text)
    return {**analyze(body.text, candidates), "mode": mode, "warning": warning}


@app.post("/api/verify")
def check(body: Check, request: Request):
    """Runs a user-typed quote through the same checker the analysis uses."""
    throttle("verify:" + (request.client.host if request.client else "unknown"), 60)
    span = find_span(body.text, body.quote)
    return {"found": span is not None, "match": body.text[span[0]:span[1]] if span else None}
