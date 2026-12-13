"""Builds frontend/src/snapshot.json WITHOUT calling Gemini.

For each demo sample, the candidate quotes below are written by hand (what a good extractor would propose).
They then go through the SAME fail-closed pipeline as live requests: every quote is verified against the text
and status/risk are decided by the rules. Nothing here is shown as live AI output; the UI labels it a saved sample.
Run from backend/:  python tools/make_samples_snapshot.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.changes import compare  # noqa: E402
from app.engine import analyze  # noqa: E402
from app.radar import radar  # noqa: E402

ROOT = Path(__file__).resolve().parents[2] / "frontend" / "src"
C = lambda category, quote, vague=False, reason="": {"category": category, "quote": quote, "vague": vague, **({"reason": reason} if reason else {})}

BASE = {
    "Bakery": [C("deliverables", "website"), C("visual_style", "modern", True, "Subjective, no reference"), C("visual_style", "look nice", True, "Subjective"),
               C("visual_style", "simple", True, "Undefined"), C("deadline", "quickly", True, "No date"), C("content", "photos and text later", True, "No date or owner")],
    "Gym": [C("deliverables", "website"), C("scope", "4 pages"), C("features", "contact form"), C("features", "gallery"),
            C("budget", "Rs. 25000"), C("deadline", "ASAP", True, "No actual date")],
    "Hinglish · हिंदी": [C("deliverables", "website"), C("deadline", "जल्दी", True, "No date"), C("content", "photos बाद में भेजूंगा", True, "No date"),
                         C("deadline", "20 December 2026"), C("budget", "budget is tight", True, "No amount")],
    "Bakery · complete": [C("deliverables", "website"), C("scope", "5-page"), C("features", "online order form"), C("features", "photo gallery"),
                          C("budget", "Rs. 40000"), C("deadline", "15 January 2027"),
                          C("content", "We will send the logo, photos and menu text by 20 December 2026"),
                          C("visual_style", "warm cream and brown with rounded fonts"), C("constraints", "WordPress"),
                          C("responsibilities", "We will own the domain and hosting, and our owner approves each page within 2 days"),
                          C("definition_of_done", "We sign off after the homepage and menu page are approved and one round of changes is done")],
    "Startup · complete": [C("deliverables", "web app"), C("scope", "3 screens: Overview, Users and Settings"),
                           C("features", "log in with email and password"), C("features", "add or remove users"),
                           C("features", "export a weekly PDF report"), C("features", "The Overview chart must refresh every 5 seconds"),
                           C("budget", "Rs. 150000"), C("deadline", "15 January 2027"),
                           C("content", "We will send the logo and brand colours by 18 December 2026"),
                           C("visual_style", "dark theme with blue accents and the Inter font"), C("constraints", "React and FastAPI on AWS"),
                           C("responsibilities", "Our CTO owns the AWS account and gives final approval"),
                           C("definition_of_done", "We sign off after a demo of all 3 screens and 2 weeks of testing")],
    "Startup": [C("deliverables", "dashboard"), C("features", "custom login", True, "Custom scope unknown"), C("features", "admin panel"),
                C("features", "real-time", True, "Real-time needs a definition"), C("visual_style", "simple", True, "Undefined"), C("deadline", "before 15 January")],
}
REPLY = {
    "Bakery · complete": [C("responsibilities", "Our owner will approve the final invoice")],
    "Startup · complete": [C("responsibilities", "Our CTO will approve the final invoice")],
    "Bakery": [C("budget", "Rs. 40000"), C("deadline", "15 January 2027"), C("scope", "Five pages: Home, Menu, Gallery, About, Contact"),
               C("content", "We will send all photos by Friday"), C("visual_style", "warm, cosy and pastel"),
               C("definition_of_done", "We approve it once the homepage and menu page are signed off")],
    "Gym": [C("deadline", "10 January 2027"), C("content", "We will send photos and trainer bios by Friday"), C("visual_style", "dark with neon green accents"),
            C("definition_of_done", "We sign off after one round of changes"), C("responsibilities", "We already own the domain, you handle hosting")],
    "Hinglish · हिंदी": [C("budget", "Budget 30000 rupees"), C("scope", "5 pages chahiye: Home, About, Menu, Gallery, Contact"),
                         C("content", "Photos main Friday tak bhej dunga"), C("visual_style", "clean white with blue accents"),
                         C("responsibilities", "Domain humare paas hai, hosting aap karna")],
    "Startup": [C("scope", "Three screens: Overview, Users, Settings"), C("features", "Login with email and password only"),
                C("features", "Data refreshes every 5 seconds"), C("budget", "Rs. 150000"), C("definition_of_done", "We sign off after a demo of the admin panel")],
}

CHANGE = {
    "Bakery · complete": "Update: please add a blog and online payments. Budget and date stay the same.",
    "Startup · complete": "Update: please add analytics and an API integration. Budget and date stay the same.",
    "Bakery": "Update: budget is now Rs. 30000 and we need it live by 5 January 2027. Also add a blog and online payments.",
    "Gym": "Can we move the launch to 2 January 2027 and make it 7 pages? Also add a chatbot. Budget stays Rs. 25000.",
    "Hinglish · हिंदी": "Budget ab 25000 rupees hai, aur 8 pages chahiye. Also add a blog.",
    "Startup": "Budget is now Rs. 120000. Also add analytics and an API integration.",
}


def result(text, candidates):
    out = analyze(text, candidates)
    verified = sum(len(p["quotes"]) for p in out["points"] if p["status"] != "missing")
    meta = {"mode": "ai", "model": "saved-sample", "fallback_used": False, "attempts": 0, "latency_ms": 0, "error_code": None,
            "candidates_received": len(candidates), "candidates_verified": verified}
    return {**out, "radar": radar(text), "mode": "ai", "warning": None, "api_meta": meta}

samples = json.loads((ROOT / "samples.json").read_text(encoding="utf-8"))
snapshot = {}
for s in samples:
    name, text, reply = s["name"], s["text"], s["reply"]
    joined = f"{text}\n\nClient reply: {reply}"
    first, second = result(text, BASE[name]), result(joined, BASE[name] + REPLY[name])
    dropped = (len(BASE[name]) - first["api_meta"]["candidates_verified"] >= 0) and [d for d in first["discarded"] + second["discarded"]]
    if dropped:
        print(f"WARNING {name}: quotes failed verification:", [d["quote"] for d in dropped])
    snapshot[text] = {"analysis": first, "after": second, "changes": compare(text, reply), "change_demo": {"message": CHANGE[name], "result": compare(joined, CHANGE[name])}, "saved_at": "curated"}
    print(f"{name}: {len(first['points'])} points, readiness {first['risk_profile']['readiness_score']} -> {second['risk_profile']['readiness_score']}")
(ROOT / "snapshot.json").write_text(json.dumps(snapshot, ensure_ascii=False, indent=1), encoding="utf-8")
