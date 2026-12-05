"""Turns untrusted candidates into verified points. Status and risk are decided here."""
import re

from .rules import CATEGORIES, VAGUE_TERMS, risk
from .verify import find_span

RANK = {"High": 0, "Medium": 1, "Low": 2}


def _vague_in(text: str):
    for term, info in VAGUE_TERMS.items():
        span = find_span(text, term)
        if span:
            yield term, info, span


def _point(category, status, quote=None, span=None, scores=None, note=""):
    scores = scores or CATEGORIES[category][1]
    return {
        "category": category,
        "title": CATEGORIES[category][0],
        "status": status,
        "quote": quote,
        "span": list(span) if span else None,
        "risk": "Low" if status == "confirmed" else risk(scores),
        "scores": dict(zip(("scope", "unverifiable", "pricing"), scores)),
        "question": None if status == "confirmed" else CATEGORIES[category][2],
        "note": note,
    }


def analyze(text: str, candidates: list[dict]) -> dict:
    points, seen, rejected = [], set(), 0

    for item in candidates:
        if not isinstance(item, dict):
            rejected += 1
            continue
        category, quote = item.get("category"), item.get("quote")
        span = find_span(text, quote) if isinstance(quote, str) else None
        if category not in CATEGORIES or span is None:
            rejected += 1
            continue
        if (category, span) in seen:
            continue
        seen.add((category, span))
        exact = text[span[0]:span[1]]
        vague = [t for t, (cat, _), _ in _vague_in(exact) if cat == category]
        if vague:
            points.append(_point(category, "unclear", exact, span, VAGUE_TERMS[vague[0]][1],
                                 f"'{vague[0]}' cannot be measured."))
        elif item.get("vague") is True:
            points.append(_point(category, "unclear", exact, span, note="Stated, but not specific."))
        else:
            points.append(_point(category, "confirmed", exact, span))

    # Vague terms are flagged even if the model overlooked them.
    for term, (category, scores), span in _vague_in(text):
        if any(p["category"] == category and p["span"] and p["span"][0] <= span[0] and span[1] <= p["span"][1]
               for p in points):
            continue
        points.append(_point(category, "unclear", text[span[0]:span[1]], span, scores,
                             f"'{term}' cannot be measured."))

    covered = {p["category"] for p in points}
    points += [_point(c, "missing", note="The request never settles this.") for c in CATEGORIES if c not in covered]
    points.sort(key=lambda p: (RANK[p["risk"]], p["status"] != "missing", p["category"]))
    for number, point in enumerate(points, 1):
        point["id"] = f"p{number}"

    return {"points": points, "unclaimed": unclaimed(text, points), "rejected": rejected}


def unclaimed(text: str, points: list[dict]) -> list[str]:
    """Sentences no point quotes, ignoring greetings and sign-offs."""
    spans = [p["span"] for p in points if p["span"]]
    result = []
    for match in re.finditer(r"[^.!?\n]+[.!?]*", text):
        sentence = match.group().strip()
        words = re.findall(r"[^\W_]+", sentence.lower())
        if not words or (len(words) <= 3 and words[0] in {"hi", "hello", "hey", "thanks", "thank", "regards", "best"}):
            continue
        if not any(s < match.end() and e > match.start() for s, e in spans):
            result.append(sentence)
    return result
