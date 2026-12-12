"""Shareable client confirmation threads.

A freelancer turns the ranked questions into a private link. The client answers on that link, and the freelancer
reads the answers with a separate owner key. Two random tokens, 7-day expiry, no accounts.

Storage: SQLite by default (fine locally, but the disk of a free Render service is wiped when it restarts).
For durable storage set SUPABASE_URL and SUPABASE_SERVICE_KEY and create the table from backend/supabase.sql.
"""
import hmac
import json
import logging
import os
import re
import secrets
import sqlite3
import tempfile
import time
from pathlib import Path

import httpx

TTL_SECONDS = 7 * 24 * 3600
MAX_QUESTIONS, MAX_ANSWER = 12, 1000
HEDGE = re.compile(r"\b(?:maybe|not sure|tbd|depends|decide later|will tell|not decided|don'?t know|dont know|pata nahi)\b", re.I)


def new_tokens() -> tuple[str, str]:
    return secrets.token_urlsafe(12), secrets.token_urlsafe(24)


def clean_questions(raw: list[dict]) -> list[dict]:
    out, seen = [], set()
    for i, q in enumerate(raw[:MAX_QUESTIONS]):
        text = str(q.get("question", "")).strip()[:300]
        if not text:
            continue
        qid = re.sub(r"[^a-z0-9_-]", "", str(q.get("id") or f"q{i+1}").lower())[:40] or f"q{i+1}"
        if qid in seen:
            qid = f"{qid}-{i+1}"
        seen.add(qid)
        out.append({"id": qid, "category": str(q.get("category", ""))[:40], "question": text})
    return out


def answer_state(question_ids: list[str], answers: dict[str, dict]) -> dict[str, str]:
    """answered / hedged / open for every question."""
    state = {}
    for qid in question_ids:
        text = (answers.get(qid) or {}).get("text", "").strip()
        state[qid] = "open" if not text else "hedged" if HEDGE.search(text) else "answered"
    return state


class SqliteStore:
    def __init__(self, path: str | None = None):
        default = Path(__file__).resolve().parent.parent / "data" / "threads.db"
        target = Path(path or os.getenv("THREADS_DB") or default)
        try:
            target.parent.mkdir(parents=True, exist_ok=True)
            self.path = target
            with self._db() as db:
                db.execute("""CREATE TABLE IF NOT EXISTS threads(id TEXT PRIMARY KEY, owner_key TEXT, title TEXT, source TEXT,
                              questions TEXT, answers TEXT, created_at REAL, updated_at REAL, expires_at REAL)""")
        except (OSError, sqlite3.Error):
            self.path = Path(tempfile.gettempdir()) / "briefready_threads.db"
            self.path.parent.mkdir(parents=True, exist_ok=True)
            with self._db() as db:
                db.execute("""CREATE TABLE IF NOT EXISTS threads(id TEXT PRIMARY KEY, owner_key TEXT, title TEXT, source TEXT,
                              questions TEXT, answers TEXT, created_at REAL, updated_at REAL, expires_at REAL)""")

    def _db(self):
        return sqlite3.connect(self.path, timeout=5)

    durable = False

    def create(self, tid, owner_key, title, source, questions):
        now = time.time()
        with self._db() as db:
            db.execute("DELETE FROM threads WHERE expires_at < ?", (now,))
            db.execute("INSERT INTO threads VALUES(?,?,?,?,?,?,?,?,?)",
                       (tid, owner_key, title, source, json.dumps(questions), "{}", now, now, now + TTL_SECONDS))
        return now + TTL_SECONDS

    def get(self, tid):
        with self._db() as db:
            row = db.execute("SELECT id,owner_key,title,source,questions,answers,created_at,updated_at,expires_at FROM threads WHERE id=?", (tid,)).fetchone()
        if not row or row[8] < time.time():
            return None
        return {"id": row[0], "owner_key": row[1], "title": row[2], "source": row[3], "questions": json.loads(row[4]),
                "answers": json.loads(row[5]), "created_at": row[6], "updated_at": row[7], "expires_at": row[8]}

    def save_answers(self, tid, answers):
        with self._db() as db:
            db.execute("UPDATE threads SET answers=?, updated_at=? WHERE id=?", (json.dumps(answers), time.time(), tid))


class SupabaseStore:
    durable = True

    def __init__(self, url: str, key: str):
        self.base = url.rstrip("/") + "/rest/v1/threads"
        # New sb_secret_ keys are not JWTs: they go in the apikey header only. Legacy service_role keys are JWTs and also need Bearer.
        self.headers = {"apikey": key, "Content-Type": "application/json", "Prefer": "return=representation"}
        if not key.startswith("sb_"):
            self.headers["Authorization"] = f"Bearer {key}"

    def _call(self, method, params=None, body=None):
        r = httpx.request(method, self.base, params=params, json=body, headers=self.headers, timeout=8)
        if r.status_code >= 400:
            logging.getLogger("briefready").error("supabase %s %s -> %s %s", method, self.base, r.status_code, r.text[:300])
            r.raise_for_status()
        return r.json() if r.content else []

    def create(self, tid, owner_key, title, source, questions):
        now = time.time()
        self._call("DELETE", {"expires_at": f"lt.{now}"})
        self._call("POST", body={"id": tid, "owner_key": owner_key, "title": title, "source": source, "questions": questions,
                                 "answers": {}, "created_at": now, "updated_at": now, "expires_at": now + TTL_SECONDS})
        return now + TTL_SECONDS

    def get(self, tid):
        rows = self._call("GET", {"id": f"eq.{tid}", "select": "*"})
        if not rows or rows[0]["expires_at"] < time.time():
            return None
        return rows[0]

    def save_answers(self, tid, answers):
        self._call("PATCH", {"id": f"eq.{tid}"}, {"answers": answers, "updated_at": time.time()})


_store = None


def store():
    global _store
    if _store is None:
        url, key = (os.getenv("SUPABASE_URL") or "").strip(), (os.getenv("SUPABASE_SERVICE_KEY") or "").strip()
        _store = SupabaseStore(url, key) if url and key else SqliteStore()
    return _store


def reset_store() -> None:
    global _store
    _store = None


def owner_ok(thread: dict, key: str) -> bool:
    return hmac.compare_digest(str(thread["owner_key"]), str(key or ""))
