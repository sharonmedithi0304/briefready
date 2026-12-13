from app.engine import analyze


def _pt(text, cat):
    return next(p for p in analyze(text, [])["points"] if p["category"] == cat)


def test_budget_unit_typos_are_found():
    for text, quote in [
        ("website for my bar, budget is 30Thousand", "30Thousand"),
        ("website, bugdet is 30 thosand", "30 thosand"),
        ("website, budget 30,000 rs", "30,000 rs"),
        ("website, budget around thirty thousand rupees", "thirty thousand"),
        ("website, my budget is 2 lakhs", "2 lakhs"),
    ]:
        p = _pt(text, "budget")
        assert p["status"] == "confirmed" and p["quotes"] == [quote], text
        s, e = p["spans"][0]
        assert text[s:e] == quote


def test_duration_with_typo_is_a_deadline():
    assert _pt("need it in 30 days of time", "deadline")["quotes"] == ["30 days"]
    assert _pt("ready within 3 wekks", "deadline")["status"] == "confirmed"


def test_vague_word_typos_are_flagged_with_real_span():
    text = "we want a modren and simpel design"
    p = _pt(text, "visual_style")
    assert p["status"] == "unclear"
    s, e = p["spans"][0]
    assert text[s:e] in ("modren", "simpel")


def test_no_false_budget_from_asking_for_price_or_counts():
    assert _pt("How much would a website cost?", "budget")["status"] == "missing"
    assert _pt("Need 1000 products listed", "budget")["status"] == "missing"
    assert _pt("launch in 2027 with 5 pages", "budget")["status"] == "missing"


def test_normal_words_are_not_typos():
    text = "a secured portal, simply put, with minimum risk"
    assert all(p["status"] == "missing" for p in analyze(text, [])["points"] if p["category"] == "visual_style")
