import pytest
from fastapi.testclient import TestClient

from app import threads as th
from app.changes import compare
from app.main import app, hits
from app.radar import radar
from eval.run_eval import run_changes, run_radar

BEFORE = "We need a website for our bakery with 5 pages. Budget is ₹50,000, live by 20 January 2027."


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("THREADS_DB", str(tmp_path / "t.db"))
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    th.reset_store(); hits.clear()
    yield TestClient(app)
    th.reset_store(); hits.clear()


# ---- improvement 1: contradiction and scope change
def test_budget_cut_and_deadline_moved_are_flagged_with_quotes():
    out = compare(BEFORE, "Budget is now ₹40,000 and we need it by 10 January 2027.")
    kinds = {c["kind"]: c for c in out["changes"]}
    assert kinds["budget"]["before"] == "₹50,000" and kinds["budget"]["after"] == "₹40,000"
    assert "earlier" in kinds["deadline"]["title"]


def test_added_pages_without_budget_change_is_scope_creep():
    out = compare(BEFORE, "Please make it 8 pages.")
    assert out["verdict"] == "Scope creep warning" and out["warning"]


def test_no_change_message_is_clean():
    assert compare(BEFORE, "Looks good, please go ahead.")["verdict"] == "No changes"


def test_dates_are_not_mistaken_for_money():
    assert compare(BEFORE, "Live by 20 February 2027.")["changes"][0]["kind"] == "deadline"


# ---- improvement 2: omission radar
def test_shop_without_payment_or_shipping_raises_high_alert():
    out = radar("I need a webshop for my art prints. Make it look premium.")
    assert out["type"] == "ecommerce" and out["alert"] == "High"
    assert {"payment", "shipping"} <= set(out["missing"])


def test_saas_without_login_or_roles_is_flagged():
    out = radar("We want a SaaS dashboard for tracking invoices for small shops.")
    assert out["type"] == "saas" and {"auth", "roles"} <= set(out["missing"])


def test_present_items_carry_exact_evidence():
    text = "Online shop with 40 products, Razorpay payments and courier delivery."
    for item in radar(text)["items"]:
        if item["present"]:
            assert item["evidence"] in text


def test_bug_fix_request_is_not_classified_as_a_project():
    assert radar("Please fix the login bug on our checkout page.")["type"] is None


def test_labelled_sets_do_not_regress():
    r, c = run_radar(), run_changes()
    assert r["type_accuracy"] >= 0.9 and r["high_missing_recall"] >= 0.9 and r["high_missing_precision"] >= 0.9
    assert c["kind_precision"] >= 0.9 and c["kind_recall"] >= 0.9 and c["scope_creep_accuracy"] >= 0.9


# ---- improvement 3: shareable client confirmation page
QUESTIONS = [{"id": "budget", "category": "budget", "question": "What budget range are you working with?"},
             {"id": "deadline", "category": "deadline", "question": "What is the exact date you need this live?"}]


def make(client):
    r = client.post("/api/threads", json={"title": "Bakery site", "source": BEFORE, "questions": QUESTIONS})
    assert r.status_code == 200
    return r.json()


def test_client_never_sees_owner_key_or_request_text(client):
    t = make(client)
    view = client.get(f"/api/threads/{t['id']}").json()
    assert "owner_key" not in view and "source" not in view and len(view["questions"]) == 2


def test_client_answers_flow_to_owner_with_state(client):
    t = make(client)
    r = client.post(f"/api/threads/{t['id']}/answers", json={"answers": [{"qid": "budget", "text": "Around 45000 rupees"}, {"qid": "deadline", "text": "not sure yet"}]})
    assert r.json()["state"] == {"budget": "answered", "deadline": "hedged"}
    own = client.get(f"/api/threads/{t['id']}/owner", headers={"X-Owner-Key": t["owner_key"]}).json()
    assert own["counts"] == {"answered": 1, "hedged": 1, "open": 0}
    assert own["reply_text"] == "Around 45000 rupees"


def test_owner_key_is_required_and_wrong_key_is_rejected(client):
    t = make(client)
    assert client.get(f"/api/threads/{t['id']}/owner").status_code == 404
    assert client.get(f"/api/threads/{t['id']}/owner", headers={"X-Owner-Key": "wrong"}).status_code == 404


def test_unknown_thread_and_unknown_question(client):
    assert client.get("/api/threads/nope").status_code == 404
    t = make(client)
    assert client.post(f"/api/threads/{t['id']}/answers", json={"answers": [{"qid": "zzz", "text": "x"}]}).status_code == 422


def test_expired_thread_is_gone(client, monkeypatch):
    t = make(client)
    monkeypatch.setattr(th.time, "time", lambda: t["expires_at"] + 5)
    assert client.get(f"/api/threads/{t['id']}").status_code == 404


def test_clearing_an_answer_reopens_the_question(client):
    t = make(client)
    client.post(f"/api/threads/{t['id']}/answers", json={"answers": [{"qid": "budget", "text": "50000"}]})
    r = client.post(f"/api/threads/{t['id']}/answers", json={"answers": [{"qid": "budget", "text": "  "}]})
    assert r.json()["state"]["budget"] == "open"


def test_thread_storage_error_returns_503_not_unhandled_500(client, monkeypatch):
    def boom(*_args, **_kwargs):
        raise OSError("disk read-only")

    monkeypatch.setattr(th.store(), "create", boom)
    res = client.post(
        "/api/threads",
        json={"title": "Bakery site", "source": BEFORE, "questions": QUESTIONS},
        headers={"Origin": "http://localhost:5173"},
    )
    assert res.status_code == 503
    assert res.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_launch_date_wins_over_other_dates_in_the_message():
    before = "It must be live by 15 January 2027. We send photos by 20 December 2026. We approve pages within 2 days."
    changes = compare(before, "We now need it live by 5 January 2027.")["changes"]
    assert [(c["kind"], c["before"], c["after"]) for c in changes] == [("deadline", "15 January 2027", "5 January 2027")]
