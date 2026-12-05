"""Turns untrusted candidates into verified points. Status and risk are decided here."""
import re

from .rules import CATEGORIES, VAGUE_TERMS, risk
from .verify import find_span

RANK = {"High": 0, "Medium": 1, "Low": 2}
PRICE_ASK = re.compile(
    r"[^.!?\n]*\b(give (us|me) (a |an )?(price|quote|estimate)|how much|what (would|will|does) (it|this) cost)\b[^.!?\n]*[.!?]*",
    re.IGNORECASE)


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
        "quotes": [quote] if quote else [],
        "spans": [list(span)] if span else [],
        "asked": None,
        "asked_span": None,
        "risk": "Low" if status == "confirmed" else risk(scores),
        "scores": dict(zip(("scope", "unverifiable", "pricing"), scores)),
        "question": None if status == "confirmed" else CATEGORIES[category][2],
        "note": note,
    }


def analyze(text: str, candidates: list[dict]) -> dict:
    points, seen, discarded = [], set(), []
    ask = PRICE_ASK.search(text)

    for item in candidates:
        if not isinstance(item, dict):
            discarded.append({"quote": str(item)[:200], "reason": "Malformed suggestion"})
            continue
        category, quote = item.get("category"), item.get("quote")
        span = find_span(text, quote) if isinstance(quote, str) else None
        if category not in CATEGORIES or span is None:
            reason = "Unknown category" if category not in CATEGORIES else "Quote is not in the request"
            discarded.append({"quote": str(quote)[:200], "reason": reason})
            continue
        if (category == "budget" and ask and span[0] < ask.end() and span[1] > ask.start()
                and not any(c.isdigit() for c in quote)):
            continue  # asking for a price does not state a budget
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
        if any(p["category"] == category and any(s <= span[0] and span[1] <= e for s, e in p["spans"])
               for p in points):
            continue
        points.append(_point(category, "unclear", text[span[0]:span[1]], span, scores,
                             f"'{term}' cannot be measured."))

    # "login" cannot be confirmed when it is only part of an unclear "custom login".
    unclear = [(p["category"], s) for p in points if p["status"] == "unclear" for s in p["spans"]]
    points = [p for p in points if not (p["status"] == "confirmed" and any(
        c == p["category"] and s[0] <= p["spans"][0][0] and p["spans"][0][1] <= s[1] for c, s in unclear))]

    covered = {p["category"] for p in points}
    points += [_point(c, "missing", note="The request never settles this.") for c in CATEGORIES if c not in covered]
    points = merge(points)
    budget = next((p for p in points if p["category"] == "budget" and p["status"] == "missing"), None)
    if ask and budget:
        start = ask.start() + len(ask.group()) - len(ask.group().lstrip())
        budget["asked"] = text[start:ask.end()].strip()
        budget["asked_span"] = [start, start + len(budget["asked"])]
        budget["note"] = "The client asks for a price but states no budget."
    points.sort(key=lambda p: (RANK[p["risk"]], p["status"] != "missing", p["category"]))
    for number, point in enumerate(points, 1):
        point["id"] = f"p{number}"

    return {"points": points, "unclaimed": unclaimed(text, points), "rejected": len(discarded), "discarded": discarded}


def merge(points: list[dict]) -> list[dict]:
    """One card per category and status, keeping every verified quote."""
    groups: dict[tuple, dict] = {}
    for point in points:
        first = groups.setdefault((point["category"], point["status"]), point)
        if first is point:
            continue
        pairs = sorted(zip(first["spans"] + point["spans"], first["quotes"] + point["quotes"]))
        first["spans"], first["quotes"] = [s for s, _ in pairs], [q for _, q in pairs]
        first["note"] = " ".join(dict.fromkeys(filter(None, [first["note"], point["note"]])))
        if RANK[point["risk"]] < RANK[first["risk"]]:
            first["risk"], first["scores"] = point["risk"], point["scores"]
    return list(groups.values())


def unclaimed(text: str, points: list[dict]) -> list[str]:
    """Sentences no point quotes, ignoring greetings and sign-offs."""
    spans = [s for p in points for s in p["spans"]]
    spans += [p["asked_span"] for p in points if p["asked_span"]]
    result = []
    for match in re.finditer(r"[^.!?\n]+[.!?]*", text):
        sentence = match.group().strip()
        words = re.findall(r"[^\W_]+", sentence.lower())
        if not words or (len(words) <= 3 and words[0] in {"hi", "hello", "hey", "thanks", "thank", "regards", "best"}):
            continue
        if not any(s < match.end() and e > match.start() for s, e in spans):
            result.append(sentence)
    return result
