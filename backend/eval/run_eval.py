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



def run_radar():
    """Omission radar: project-type accuracy and precision/recall of missing HIGH-severity items."""
    from app.radar import radar
    data = json.loads((pathlib.Path(__file__).parent / "radar_labelled.json").read_text(encoding="utf-8"))
    ok = tp = fp = fn = 0
    for row in data:
        out = radar(row["t"]); ok += out["type"] == row["type"]
        got = {i["id"] for i in out["items"] if not i["present"] and i["severity"] == "High"} if out["type"] == row["type"] else set()
        want = set(row["high_missing"]); tp += len(want & got); fp += len(got - want); fn += len(want - got)
    return {"requests": len(data), "type_accuracy": round(ok / len(data), 3),
            "high_missing_precision": round(tp / (tp + fp), 3) if tp + fp else 1.0,
            "high_missing_recall": round(tp / (tp + fn), 3) if tp + fn else 1.0}


def run_changes():
    """Scope-change detector: per-pair detection of change kinds and scope-creep verdict."""
    from app.changes import compare
    data = json.loads((pathlib.Path(__file__).parent / "changes_labelled.json").read_text(encoding="utf-8"))
    tp = fp = fn = creep_ok = exact = 0; misses = []
    for row in data:
        out = compare(row["before"], row["after"]); got = {c["kind"] for c in out["changes"]}; want = set(row["kinds"])
        tp += len(got & want); fp += len(got - want); fn += len(want - got)
        creep = out["verdict"] == "Scope creep warning"; creep_ok += creep == row["creep"]; exact += got == want
        if got != want or creep != row["creep"]: misses.append((row["after"][:50], sorted(want), sorted(got), row["creep"], creep))
    return {"pairs": len(data), "kind_precision": round(tp / (tp + fp), 3) if tp + fp else 1.0, "kind_recall": round(tp / (tp + fn), 3) if tp + fn else 1.0,
            "exact_match": round(exact / len(data), 3), "scope_creep_accuracy": round(creep_ok / len(data), 3), "misses": misses}


if __name__ == "__main__":
    print(json.dumps({"vague_terms": run(), "radar": run_radar(), "changes": run_changes()}, ensure_ascii=False, indent=2))
