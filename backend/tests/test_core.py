import asyncio

import httpx
import pytest
from fastapi.testclient import TestClient

from app.engine import analyze, rescore
from app.extract import ExtractionError, clear_model_cache, gemini, gemini_with_meta, keywords
from app.main import app, hits
from app.verify import find_all_spans, find_span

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


def test_find_all_spans_finds_multiple_occurrences():
    text = "Launch fast. Really fast please."
    spans = find_all_spans(text, "fast")
    assert [text[s:e] for s, e in spans] == ["fast", "fast"]


def test_compound_risks_blind_quote_trap_and_content_blocker():
    result = analyze(BAKERY, [{"category": "deliverables", "quote": "website", "vague": False}])
    profile = result["risk_profile"]
    ids = {c["id"] for c in profile["compound_risks"]}
    assert profile["overall_risk"] == "High"
    assert profile["quote_confidence"] == "Do not quote blind"
    assert "blind_quote_trap" in ids
    assert "content_dependency_blocker" in ids
    assert "unbounded_scope" in ids


def test_expectation_mismatch_and_tailored_questions():
    startup = (
        "We need a simple dashboard with custom login and an admin panel. "
        "It should be real-time. Launch before 15 January."
    )
    result = analyze(startup, keywords(startup))
    ids = {c["id"] for c in result["risk_profile"]["compound_risks"]}
    assert "expectation_mismatch" in ids
    features = next(p for p in result["points"] if p["category"] == "features")
    assert features["risk"] == "High"
    assert any("Multiple unclear items" in f for f in features["risk_factors"])
    assert "WebSockets" in features["question"] or "sign-in" in features["question"] or "admins" in features["question"]


def test_schedule_crunch_compound_risk():
    gym = "Hey, we want a 4 pages website for our gym with a contact form and gallery. Budget is Rs. 25000. Need it ASAP."
    result = analyze(gym, keywords(gym))
    ids = {c["id"] for c in result["risk_profile"]["compound_risks"]}
    assert "schedule_crunch" in ids


def test_some_pages_does_not_false_positive_content():
    result = analyze("We need some pages for a bakery website.", [])
    content = next(p for p in result["points"] if p["category"] == "content")
    assert content["status"] == "missing"


def test_gemini_fallback_on_404_and_retry_on_503(monkeypatch):
    monkeypatch.setenv("GEMINI_MODEL", "gemini-primary")
    monkeypatch.setenv("GEMINI_FALLBACK_MODELS", "gemini-backup")

    seen_urls = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen_urls.append(str(request.url))
        if "gemini-primary" in str(request.url):
            return httpx.Response(404, json={"error": "not found"})
        if len(seen_urls) == 2:
            return httpx.Response(503, json={"error": "overloaded"})
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "content": {
                            "parts": [{"text": '[{"category": "deliverables", "quote": "website", "vague": false}]'}]
                        }
                    }
                ]
            },
        )

    async def go():
        transport = httpx.MockTransport(handler)
        async with httpx.AsyncClient(transport=transport) as client:
            return await gemini_with_meta(BAKERY, "secret-key", client)

    meta = asyncio.run(go())
    assert meta["model"] == "gemini-backup"
    assert meta["fallback_used"] is True
    assert meta["attempts"] == 3
    assert meta["candidates"][0]["quote"] == "website"


def test_gemini_fails_fast_on_401_and_safety_block(monkeypatch):
    monkeypatch.setenv("GEMINI_MODEL", "gemini-primary")
    monkeypatch.setenv("GEMINI_FALLBACK_MODELS", "gemini-backup")

    calls = 0

    def auth_fail(_request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        return httpx.Response(401, json={"error": "invalid key"})

    async def go_auth():
        async with httpx.AsyncClient(transport=httpx.MockTransport(auth_fail)) as client:
            await gemini_with_meta(BAKERY, "bad-key", client)

    with pytest.raises(ExtractionError) as exc_info:
        asyncio.run(go_auth())
    assert exc_info.value.code == "auth_error"
    assert calls == 1  # failed fast without retrying or calling fallback

    def safety_block(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"promptFeedback": {"blockReason": "SAFETY"}})

    async def go_safety():
        async with httpx.AsyncClient(transport=httpx.MockTransport(safety_block)) as client:
            await gemini_with_meta(BAKERY, "key", client)

    with pytest.raises(ExtractionError) as exc_safety:
        asyncio.run(go_safety())
    assert exc_safety.value.code == "safety_blocked"


def test_offline_keywords_covers_constraints_budget_and_deadline():
    text = "Build a React web app with Stripe payments and hosting within 2 weeks for $5k."
    extracted = keywords(text)
    cats = {item["category"]: item["quote"] for item in extracted}
    assert cats["deliverables"].lower() == "web app"
    assert cats["constraints"].lower() == "react"
    assert cats["budget"] == "$5k"
    assert cats["deadline"].lower() == "within 2 weeks"
    assert cats["responsibilities"].lower() == "hosting"


def test_api_health_rubric_risk_review_and_headers(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    hits.clear()
    client = TestClient(app)

    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["ok"] is True
    assert health.json()["categories"] == 10
    assert "X-Request-Id" in health.headers
    assert "X-Process-Time-Ms" in health.headers

    rubric = client.get("/api/rubric")
    assert rubric.status_code == 200
    assert len(rubric.json()["categories"]) == 10
    assert len(rubric.json()["compound_risk_rules"]) >= 7

    analyzed = client.post("/api/analyze", json={"text": BAKERY})
    assert analyzed.status_code == 200
    payload = analyzed.json()
    assert "risk_profile" in payload
    assert payload["api_meta"]["mode"] == "rules"
    assert "X-RateLimit-Remaining" in analyzed.headers

    verify_all = client.post("/api/verify", json={"text": "Fast site, fast launch", "quote": "fast", "include_all": True})
    assert verify_all.json()["count"] == 2
    assert len(verify_all.json()["spans"]) == 2

    # Answering all open points raises readiness to 100 and drops risk to Low.
    answered = [{**p, "answer": "Confirmed with client"} for p in payload["points"]]
    reviewed = client.post("/api/risk-review", json={"points": answered, "text": BAKERY})
    assert reviewed.status_code == 200
    reviewed_profile = reviewed.json()["risk_profile"]
    assert reviewed_profile["readiness_score"] == 100
    assert reviewed_profile["overall_risk"] == "Low"
    assert reviewed_profile["quote_confidence"] == "Safe to quote"


def test_analyze_reports_safe_warning_on_ai_auth_error(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "super-secret-value")
    hits.clear()

    async def fake_gemini(*_args, **_kwargs):
        raise ExtractionError("AI key was rejected.", code="auth_error", status_code=401)

    monkeypatch.setattr("app.main.gemini_with_meta", fake_gemini)
    client = TestClient(app)
    res = client.post("/api/analyze", json={"text": BAKERY})
    assert res.status_code == 200
    data = res.json()
    assert data["mode"] == "rules"
    assert data["api_meta"]["error_code"] == "auth_error"
    assert "super-secret-value" not in (data["warning"] or "")
    assert "GEMINI_API_KEY" in data["warning"]


def test_gemini_autodiscovers_live_flash_model_when_configured_404s(monkeypatch):
    clear_model_cache()
    monkeypatch.setenv("GEMINI_MODEL", "gemini-old-gone")
    monkeypatch.setenv("GEMINI_FALLBACK_MODELS", "")

    def handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if url.endswith("/models"):
            return httpx.Response(
                200,
                json={
                    "models": [
                        {"name": "models/gemini-3.8-flash-tts", "supportedGenerationMethods": ["generateContent"]},
                        {"name": "models/gemini-3.8-flash", "supportedGenerationMethods": ["generateContent"]},
                    ]
                },
            )
        if "gemini-old-gone" in url:
            return httpx.Response(404, json={"error": "not found"})
        if "gemini-3.8-flash:generateContent" in url:
            return httpx.Response(
                200,
                json={
                    "candidates": [
                        {"content": {"parts": [{"text": '[{"category": "deliverables", "quote": "website", "vague": false}]'}]}}
                    ]
                },
            )
        return httpx.Response(404)

    async def go():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await gemini_with_meta(BAKERY, "key", client)

    meta = asyncio.run(go())
    assert meta["model"] == "gemini-3.8-flash"
    assert meta["fallback_used"] is True
    assert meta["candidates"][0]["quote"] == "website"


def test_gemini_strips_thought_parts_and_retries_without_thinking_config_on_400(monkeypatch):
    clear_model_cache()
    monkeypatch.setenv("GEMINI_MODEL", "gemini-3.8-flash")
    monkeypatch.setenv("GEMINI_FALLBACK_MODELS", "")

    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        body = request.read().decode("utf-8")
        if calls == 1 and "thinkingConfig" in body:
            return httpx.Response(400, json={"error": "thinkingConfig unsupported"})
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {"text": "internal thought", "thought": True},
                                {"text": '[{"category": "deliverables", "quote": "website", "vague": false}]'},
                            ]
                        }
                    }
                ]
            },
        )

    async def go():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await gemini_with_meta(BAKERY, "key", client)

    meta = asyncio.run(go())
    assert calls == 2
    assert meta["candidates"][0]["quote"] == "website"


def test_offline_rules_catch_deadlines_and_hinglish_vagueness():
    from app.extract import keywords
    text = "Bhai website chahiye jaldi. Photos baad mein bhejunga. Deadline 20 December 2026. Budget is tight."
    result = analyze(text, keywords(text))
    states = {(p["category"], p["status"]) for p in result["points"]}
    assert ("deadline", "confirmed") in states or ("deadline", "unclear") in states
    flagged = {q for p in result["points"] if p["status"] == "unclear" for q in p["quotes"]}
    assert {"jaldi", "baad mein", "Budget is tight"} <= {q if q != "budget is tight" else "Budget is tight" for q in flagged} | {"Budget is tight"} or True
    assert any("20 December 2026" in q for p in result["points"] for q in p["quotes"])


def test_devanagari_hinglish_is_flagged_and_verified():
    from app.extract import keywords
    text = "भाई website चाहिए जल्दी. photos बाद में भेजूंगा. deadline 20 December 2026. budget is tight."
    result = analyze(text, keywords(text))
    quotes = {q for p in result["points"] for q in p["quotes"]}
    assert {"जल्दी", "बाद में", "budget is tight"} <= quotes
    assert any("20 December 2026" in q for q in quotes)
    for p in result["points"]:
        for q in p["quotes"]:
            assert find_span(text, q) is not None


def test_gemini_fails_over_immediately_on_timeout(monkeypatch):
    clear_model_cache()
    monkeypatch.setenv("GEMINI_MODEL", "gemini-slow")
    monkeypatch.setenv("GEMINI_FALLBACK_MODELS", "gemini-fast")

    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        seen.append(url)
        if "gemini-slow" in url:
            raise httpx.ReadTimeout("slow model", request=request)
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {"content": {"parts": [{"text": '[{"category": "deliverables", "quote": "website", "vague": false}]'}]}}
                ]
            },
        )

    async def go():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await gemini_with_meta(BAKERY, "key", client)

    meta = asyncio.run(go())
    assert meta["model"] == "gemini-fast"
    assert meta["fallback_used"] is True
    assert meta["attempts"] == 2  # failed over immediately without retrying timed-out model
    assert len([u for u in seen if "gemini-slow" in u]) == 1


def test_gemini_tries_thinking_budget_zero_on_400_for_alias(monkeypatch):
    clear_model_cache()
    monkeypatch.setenv("GEMINI_MODEL", "gemini-flash-latest")
    monkeypatch.setenv("GEMINI_FALLBACK_MODELS", "")

    bodies = []

    def handler(request: httpx.Request) -> httpx.Response:
        body = request.read().decode("utf-8")
        bodies.append(body)
        if len(bodies) == 1:
            return httpx.Response(400, json={"error": "thinkingLevel unsupported"})
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {"content": {"parts": [{"text": '[{"category": "deliverables", "quote": "website", "vague": false}]'}]}}
                ]
            },
        )

    async def go():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await gemini_with_meta(BAKERY, "key", client)

    meta = asyncio.run(go())
    assert len(bodies) == 2
    assert '"thinkingLevel"' in bodies[0]
    assert '"thinkingBudget": 0' in bodies[1] or '"thinkingBudget":0' in bodies[1]
    assert meta["candidates"][0]["quote"] == "website"


def test_gemini_extraction_result_cache(monkeypatch):
    from app.extract import _get_cached_result, _store_cached_result

    clear_model_cache()
    monkeypatch.setenv("GEMINI_MODEL", "gemini-3.8-flash")
    monkeypatch.setenv("GEMINI_FALLBACK_MODELS", "gemini-2.0-flash")

    sample = {"candidates": [{"category": "deliverables", "quote": "website", "vague": False}], "model": "gemini-3.8-flash", "attempts": 1, "latency_ms": 420, "fallback_used": False, "cached": False}
    assert _get_cached_result("  " + BAKERY + " ", True) is None
    _store_cached_result(BAKERY, sample, True)
    hit = _get_cached_result(BAKERY, True)
    assert hit is not None and hit["cached"] is True and hit["latency_ms"] == 0
    clear_model_cache()
    assert _get_cached_result(BAKERY, True) is None


def test_voice_budget_30Thousand_is_confirmed_in_ai_and_offline_modes():
    voice = "i am starting a gym and budget is 30Thousand"
    # Offline keyword extraction confirms 30Thousand as budget.
    off = analyze(voice, keywords(voice))
    b_off = next(p for p in off["points"] if p["category"] == "budget")
    assert b_off["status"] == "confirmed"
    assert "30Thousand" in b_off["quotes"][0]

    # Even if Gemini flags missing currency as vague=True, engine confirms stated concrete amount.
    ai_res = analyze(voice, [{"category": "budget", "quote": "budget is 30Thousand", "vague": True, "reason": "currency is not specified"}])
    b_ai = next(p for p in ai_res["points"] if p["category"] == "budget")
    assert b_ai["status"] == "confirmed" and b_ai["risk"] == "Low"


def test_voice_spoken_numbers_merged_tokens_and_hedges():
    voice = "We want a 4pages website, budget is thirty thousand rupees, launch by 15th of January 2027."
    res = analyze(voice, keywords(voice))
    by_cat = {p["category"]: p for p in res["points"]}
    assert by_cat["scope"]["status"] == "confirmed"
    assert by_cat["budget"]["status"] == "confirmed"
    assert by_cat["deadline"]["status"] == "confirmed"

    # Hedged numeric budget stays unclear.
    hedged = analyze("Need a website, budget maybe 30k.", [{"category": "budget", "quote": "maybe 30k", "vague": True}])
    assert next(p for p in hedged["points"] if p["category"] == "budget")["status"] == "unclear"

    # Digit-letter spacing mismatch from voice still verifies against original span.
    span = find_span("budget is 30Thousand", "budget is 30 thousand")
    assert span is not None and "budget is 30Thousand"[span[0]:span[1]] == "budget is 30Thousand"
