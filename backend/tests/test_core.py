import asyncio

import httpx
import pytest
from fastapi.testclient import TestClient

from app.engine import analyze
from app.extract import ExtractionError, gemini
from app.main import app, hits
from app.verify import find_span

BAKERY = ("Hi! We need a modern website built quickly for our bakery. It should look nice and be simple. "
          "We'll send some photos and text later. Can you give us a price?")


def test_quote_survives_smart_quotes_case_and_newlines():
    source = "We’ll send\n  Photos later"
    start, end = find_span(source, "we'll send photos")
    assert source[start:end] == "We’ll send\n  Photos"


@pytest.mark.parametrize("quote", ["online payments", "web", "", "..."])
def test_invented_partial_or_empty_quotes_fail(quote):
    assert find_span(BAKERY, quote) is None


def test_invented_candidate_is_discarded():
    result = analyze(BAKERY, [{"category": "budget", "quote": "5000 rupees"}, None])
    assert result["rejected"] == 2
    assert next(p for p in result["points"] if p["category"] == "budget")["status"] == "missing"


def test_vague_terms_override_the_model():
    result = analyze(BAKERY, [{"category": "deadline", "quote": "quickly", "vague": False}])
    deadline = [p for p in result["points"] if p["category"] == "deadline"]
    assert [(p["status"], p["risk"]) for p in deadline] == [("unclear", "High")]


def test_confirmed_point_quotes_the_original():
    result = analyze(BAKERY, [{"category": "deliverables", "quote": "WEBSITE", "vague": False}])
    point = next(p for p in result["points"] if p["category"] == "deliverables")
    assert point["status"] == "confirmed" and BAKERY[slice(*point["spans"][0])] == "website"


def test_api_without_key_and_limits(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    hits.clear()
    client = TestClient(app)
    assert client.post("/api/analyze", json={"text": BAKERY}).json()["mode"] == "rules"
    assert client.post("/api/analyze", json={"text": "x" * 5001}).status_code == 422
    assert client.post("/api/analyze", json={"text": " " * 20}).status_code == 422
    codes = [client.post("/api/analyze", json={"text": BAKERY}).status_code for _ in range(12)]
    assert 429 in codes


def test_bad_model_reply_raises():
    async def go():
        transport = httpx.MockTransport(lambda request: httpx.Response(200, json={"candidates": []}))
        async with httpx.AsyncClient(transport=transport) as client:
            await gemini(BAKERY, "test", client)

    with pytest.raises(ExtractionError):
        asyncio.run(go())


def test_one_card_per_category_keeps_all_quotes():
    points = analyze(BAKERY, [])["points"]
    style = [p for p in points if p["category"] == "visual_style"]
    assert len(style) == 1 and style[0]["quotes"] == ["modern", "nice", "simple"]


def test_price_request_is_shown_but_budget_stays_missing():
    result = analyze(BAKERY, [{"category": "budget", "quote": "price", "vague": True}])
    budget = [p for p in result["points"] if p["category"] == "budget"]
    assert [p["status"] for p in budget] == ["missing"]
    assert budget[0]["asked"] == "Can you give us a price?"
    assert BAKERY[slice(*budget[0]["asked_span"])] == budget[0]["asked"]
    assert result["unclaimed"] == []


def test_discarded_suggestions_are_reported():
    result = analyze(BAKERY, [{"category": "features", "quote": "online payments"}])
    assert result["discarded"] == [{"quote": "online payments", "reason": "Quote is not in the request"}]


def test_verify_endpoint():
    hits.clear()
    client = TestClient(app)
    good = client.post("/api/verify", json={"text": BAKERY, "quote": "MODERN website"}).json()
    fake = client.post("/api/verify", json={"text": BAKERY, "quote": "online payments"}).json()
    assert good == {"found": True, "match": "modern website"} and fake == {"found": False, "match": None}


def test_part_of_a_vague_phrase_is_not_confirmed():
    result = analyze("We need a custom login for staff.", [{"category": "features", "quote": "login"}])
    features = [p for p in result["points"] if p["category"] == "features"]
    assert [(p["status"], p["quotes"]) for p in features] == [("unclear", ["custom login"])]
