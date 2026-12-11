"""Measures the deterministic (keyword-rules) engine on a hand-labelled set. Run: python -m eval.run_eval"""
import json, pathlib, sys
from app.engine import _vague_in, analyze
from app.extract import keywords

DATA = json.loads((pathlib.Path(__file__).parent / "labelled.json").read_text(encoding="utf-8"))

def status(points, cat):
    # worst-first: confirmed only if every point of the category is confirmed
    got = [p["status"] for p in points if p["category"] == cat]
    if not got: return "missing"
    if all(s == "confirmed" for s in got): return "confirmed"
    return "unclear" if "unclear" in got else "missing"

def run():
    tp = fp = fn = 0; st_ok = st_n = 0; misses = []
    for row in DATA:
        found = {term.lower() for term, _, _ in _vague_in(row["t"])}
        want = {t.lower() for t in row["terms"]}
        tp += len(found & want); fp += len(found - want); fn += len(want - found)
        if found != want: misses.append((row["t"][:50], sorted(want - found), sorted(found - want)))
        pts = analyze(row["t"], keywords(row["t"]))["points"]
        for cat in ("budget", "deadline"):
            st_n += 1; st_ok += status(pts, cat) == row[cat]
    p = tp / (tp + fp) if tp + fp else 1; r = tp / (tp + fn) if tp + fn else 1
    return {"requests": len(DATA), "term_precision": round(p, 3), "term_recall": round(r, 3),
            "budget_deadline_accuracy": round(st_ok / st_n, 3), "misses": misses}

if __name__ == "__main__":
    out = run(); print(json.dumps(out, ensure_ascii=False, indent=2)); sys.exit(0)
