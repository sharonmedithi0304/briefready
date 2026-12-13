import asyncio
import json

import httpx
from fastapi.testclient import TestClient

from app.ask import ask, build_context, grounded
from app.engine import analyze
from app.extract import keywords
from app.main import app, hits

TEXT = "We want a 4 pages website with a contact form. Budget is Rs. 25000. Need it ASAP."
POINTS = analyze(TEXT, keywords(TEXT))["points"]


def run(answer, supported=True, status=200):
    seen = {}

    def handler(request):
        seen["body"] = json.loads(request.content)
        seen["key_header"] = request.headers.get("x-goog-api-key")
        payload = {"candidates": [{"content": {"parts": [{"text": json.dumps({"answer": answer, "supported": supported})}]}}]}
        return httpx.Response(status, json=payload)

    async def go():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await ask(TEXT, "What is the budget?", POINTS, "secret", client)

    return asyncio.run(go()), seen


def test_grounded_answer_is_returned_and_key_stays_in_header():
    result, seen = run('The client states "Rs. 25000".')
    assert result["mode"] == "ai"
    assert seen["key_header"] == "secret"
    assert "secret" not in json.dumps(seen["body"])


def test_invented_number_is_rejected():
    assert run("The budget is Rs. 90000.")[0] == {"mode": "none", "reason": "unverified"}


def test_invented_quote_is_rejected():
    assert run('The client asked for "online payments".')[0]["reason"] == "unverified"


def test_unsupported_and_failed_calls_give_no_answer():
    assert run("I do not know.", supported=False)[0]["reason"] == "not_in_brief"
    assert run("x", status=500)[0]["reason"] == "unavailable"
    assert run("x", status=403)[0]["reason"] == "auth_error"


def test_context_drops_quotes_that_are_not_in_the_request():
    fake = [{"category": "budget", "status": "confirmed", "risk": "Low", "quotes": ["Rs. 999999"]}]
    assert "999999" not in build_context(TEXT, fake)


def test_grounded_ignores_thousands_separators():
    assert grounded("It is Rs. 25,000.", build_context(TEXT, POINTS), "budget?")


def test_endpoint_without_key_says_so(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    hits.clear()
    reply = TestClient(app).post("/api/ask", json={"text": TEXT, "question": "What is the budget?", "points": POINTS})
    assert reply.json() == {"mode": "none", "reason": "no_api_key"}
