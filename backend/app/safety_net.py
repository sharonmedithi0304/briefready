"""Deterministic safety net: finds amounts, durations and vague words the model overlooked, including typos.

Everything returned is a candidate quote copied from the request. engine.analyze still verifies each one
against the original text, so nothing here can invent a claim.
"""
import difflib
import re

from .rules import VAGUE_TERMS

_MULT_WORDS = {
    "k": 1e3, "thousand": 1e3, "thousands": 1e3, "grand": 1e3,
    "lakh": 1e5, "lakhs": 1e5, "lac": 1e5, "lacs": 1e5, "crore": 1e7, "crores": 1e7,
    "million": 1e6, "millions": 1e6, "m": 1e6,
}
_CURRENCY_WORDS = {"rupees", "rupee", "inr", "usd", "dollars", "dollar", "eur", "euros", "gbp", "pounds", "rs"}
_MONEY_CONTEXT = ("budget", "cost", "price", "spend", "pay", "afford", "quote", "charge", "investment")
_TENS = {"ten": 10, "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60, "seventy": 70, "eighty": 80, "ninety": 90}
_DURATION_UNITS = ("days", "weeks", "months", "day", "week", "month")
_TIME_LEAD = {"in", "within", "by", "about", "around", "for", "take", "takes", "need", "needed", "deadline", "launch",
              "live", "ready", "done", "deliver", "finish", "complete", "time", "have", "only", "just", "under"}
_TYPO_FIXES = {"cheep": "cheap", "modren": "modern", "proffesional": "professional", "profesional": "professional",
               "assap": "asap", "asaap": "asap", "urgnt": "urgent", "simpel": "simple", "minmal": "minimal",
               "afordable": "affordable", "affordble": "affordable", "reasonble": "reasonable"}

_NUMBER = re.compile(
    r"(?P<cur>₹|\$|€|£|\brs\.?\s?|\binr\s?|\busd\s?)?(?P<num>\d[\d,]*(?:\.\d+)?)(?:\s?(?P<unit>[A-Za-z]{1,10}))?", re.I)
_WORDNUM = re.compile(r"\b(?P<tens>" + "|".join(_TENS) + r")[\s-]+(?P<unit>[A-Za-z]{4,10})\b", re.I)


def _close(word: str, options, cutoff: float = 0.78) -> str | None:
    word = word.lower()
    if word in options:
        return word
    if len(word) <= 2:
        return None
    hit = difflib.get_close_matches(word, list(options), n=1, cutoff=cutoff)
    return hit[0] if hit else None


def _money_context(before: str) -> bool:
    """True if one of the last few words before an amount is (a typo of) budget, cost, price, spend or pay."""
    words = re.findall(r"[A-Za-z]+", before)[-4:]
    return any(len(w) >= 3 and _close(w, _MONEY_CONTEXT, 0.8) for w in words)


def _budget(text: str) -> list[dict]:
    found: list[dict] = []
    for m in _NUMBER.finditer(text):
        number = float(m.group("num").replace(",", "") or 0)
        unit = (m.group("unit") or "").lower()
        mult_word = _close(unit, _MULT_WORDS) if unit else None
        cur_word = unit in _CURRENCY_WORDS or (unit and len(unit) > 2 and _close(unit, _CURRENCY_WORDS, 0.85) is not None)
        has_marker = bool(m.group("cur")) or bool(mult_word) or bool(cur_word)
        context = _money_context(text[: m.start()])
        # A unit like "30Thousand" or "5 lakhs" counts when there is money wording or a currency marker nearby.
        if mult_word and not (context or m.group("cur")):
            if mult_word in ("k", "m", "grand"):
                continue
        if not (has_marker or (context and number >= 500)):
            continue
        if not (context or m.group("cur") or cur_word or mult_word in ("lakh", "lakhs", "lac", "lacs", "crore", "crores", "thousand", "thousands")):
            continue
        end = m.end() if (mult_word or cur_word) else m.end("num")
        found.append({"category": "budget", "quote": text[m.start():end].strip(), "vague": False})
    for m in _WORDNUM.finditer(text):
        unit = _close(m.group("unit"), _MULT_WORDS)
        if unit in ("thousand", "thousands", "lakh", "lakhs", "lac", "lacs") and _money_context(text[: m.start()]):
            found.append({"category": "budget", "quote": m.group(0), "vague": False})
    return found


def _deadline(text: str) -> list[dict]:
    found: list[dict] = []
    for m in re.finditer(r"\b(?P<n>\d{1,3})\s?(?P<unit>[A-Za-z]{3,8})\b(?P<tail>\s+of\s+time)?", text, re.I):
        unit = _close(m.group("unit"), _DURATION_UNITS, 0.8)
        if not unit:
            continue
        lead = {w.lower() for w in re.findall(r"[A-Za-z]+", text[: m.start()])[-4:]}
        if m.group("tail") or (lead & _TIME_LEAD):
            found.append({"category": "deadline", "quote": text[m.start():m.end("unit")], "vague": False})
    return found


def _typos(text: str) -> list[dict]:
    """Vague words with a one-letter slip (transposed, missing or extra letter)."""
    found: list[dict] = []
    terms = [t for t in VAGUE_TERMS if " " not in t and "-" not in t and len(t) >= 5 and t.isascii()]
    for m in re.finditer(r"[A-Za-z]{5,}", text):
        word = m.group().lower()
        if word in VAGUE_TERMS:
            continue
        target = _TYPO_FIXES.get(word)
        if target is None:
            for term in terms:
                if word.startswith(term) or term.startswith(word) or word[0] != term[0] or abs(len(word) - len(term)) > 1:
                    continue
                if _edits_ok(word, term):
                    target = term
                    break
        if target and target in VAGUE_TERMS:
            found.append({"category": VAGUE_TERMS[target][0], "quote": m.group(), "vague": True, "reason": f"Looks like a typo of '{target}'"})
    return found


def _edits_ok(a: str, b: str) -> bool:
    """One transposition, one missing letter or one extra letter. Substitutions are left out on purpose."""
    if len(a) == len(b):
        diff = [i for i in range(len(a)) if a[i] != b[i]]
        return len(diff) == 2 and diff[1] == diff[0] + 1 and a[diff[0]] == b[diff[1]] and a[diff[1]] == b[diff[0]]
    short, long_ = (a, b) if len(a) < len(b) else (b, a)
    return any(long_[:i] + long_[i + 1:] == short for i in range(len(long_)))


def rescue(text: str, candidates: list[dict]) -> list[dict]:
    """Extra candidates for what the model skipped. Only added where the model offered nothing usable."""
    def has(category: str, test) -> bool:
        return any(isinstance(c, dict) and c.get("category") == category and isinstance(c.get("quote"), str) and test(c["quote"]) for c in candidates)

    extra: list[dict] = []
    if not has("budget", lambda q: any(ch.isdigit() for ch in q) or any(w in q.lower() for w in _MULT_WORDS)):
        extra += _budget(text)[:1]
    if not has("deadline", lambda q: any(ch.isdigit() for ch in q)):
        extra += _deadline(text)[:1]
    extra += _typos(text)
    return extra
