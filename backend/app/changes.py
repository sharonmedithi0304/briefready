"""Contradiction and scope-change detection between two messages (or two versions of a brief).

Compares what the later message says about budget, deadline, size (pages, products) and features with what
the earlier one said. Every reported change carries exact quotes from the texts. Deterministic, no model call.
"""
import re
from datetime import date

MONTHS = {m: i + 1 for i, m in enumerate(["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"])}
MONTHS.update({"jan": 1, "feb": 2, "mar": 3, "apr": 4, "jun": 6, "jul": 7, "aug": 8, "sep": 9, "sept": 9, "oct": 10, "nov": 11, "dec": 12})

FEATURES = {
    "login": r"\b(?:log ?in|sign ?in|sign ?up|accounts?)\b",
    "admin panel": r"\badmin(?:istrator)?(?: panel| dashboard| area)?\b",
    "payments": r"\b(?:payments?|razorpay|stripe|paypal|checkout|upi)\b",
    "chatbot": r"\b(?:chat ?bot|live chat|chat)\b",
    "notifications": r"\b(?:push )?notifications?\b",
    "dashboard": r"\bdashboards?\b",
    "analytics": r"\b(?:analytics|reports?|reporting)\b",
    "blog": r"\bblog\b",
    "booking": r"\b(?:booking|appointments?|reservations?)\b",
    "multi-language": r"\b(?:multi-?language|multilingual|hindi version|translations?)\b",
    "search": r"\bsearch\b",
    "api integration": r"\b(?:api|integrations?|webhooks?)\b",
    "mobile app": r"\b(?:mobile app|android app|ios app)\b",
    "AI feature": r"\b(?:ai|machine learning|recommendations?)\b",
    "reviews": r"\b(?:reviews?|ratings?|testimonials?)\b",
    "coupons": r"\b(?:coupons?|discount codes?|promo codes?)\b",
    "maps": r"\b(?:google maps|map)\b",
    "whatsapp": r"\bwhatsapp\b",
    "newsletter": r"\b(?:newsletter|mailing list|email campaigns?)\b",
    "cms": r"\b(?:cms|content management|edit content myself)\b",
    "seo": r"\bseo\b",
    "dark mode": r"\bdark mode\b",
    "real-time": r"\b(?:real-?time|live updates?)\b",
    "inventory": r"\b(?:inventory|stock management)\b",
    "wishlist": r"\bwish ?list\b",
    "subscriptions": r"\b(?:subscriptions?|memberships?|recurring)\b",
}
CUES = re.compile(r"\b(?:also|additionally|one more thing|in addition|on top of that|as well|plus|can we add|could you add|please add|add (?:a|an|the)|we(?:'d| would) also like)\b", re.I)
REMOVAL = re.compile(r"\b(?:remove|drop|skip|no longer need|don'?t need|do not need|not needed|cancel|without)\s+(?:the\s+|a\s+|an\s+)?([a-z\- ]{3,30})", re.I)

_AMOUNT = re.compile(
    r"(?P<cur>₹|rs\.?|inr|\$|usd|€|eur|£|gbp)?\s?(?P<num>\d[\d,]*(?:\.\d+)?)\s?(?P<unit>lakhs?|lacs?|crores?|k|m)?\s?(?P<cur2>inr|rupees|usd|dollars|eur|gbp)?\b", re.I)
_BUDGET_CTX = re.compile(r"(?:budget|pay|spend|cost|price|quote|afford|₹|rs\.?|inr|\$|usd|€|£)", re.I)
_DATE_ABS = re.compile(
    r"\b(?P<d1>\d{1,2})(?:st|nd|rd|th)?\s+(?P<m1>" + "|".join(sorted(MONTHS, key=len, reverse=True)) + r")\.?,?\s*(?P<y1>\d{4})?\b|"
    r"\b(?P<m2>" + "|".join(sorted(MONTHS, key=len, reverse=True)) + r")\.?\s+(?P<d2>\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(?P<y2>\d{4}))?\b|"
    r"\b(?P<y3>\d{4})-(?P<m3>\d{2})-(?P<d3>\d{2})\b|\b(?P<d4>\d{1,2})/(?P<m4>\d{1,2})/(?P<y4>\d{2,4})\b", re.I)
_DATE_REL = re.compile(r"\b(?:in|within|by)\s+(?P<n>\d+)\s+(?P<u>days?|weeks?|months?)\b", re.I)
_LAUNCH = re.compile(r"\b(?:live|launch(?:ed)?|deadline|due)\b[^.!?\n\d]{0,20}$", re.I)
_SIZE = re.compile(r"\b(?P<n>\d+)\s*(?:\+\s*)?(?P<what>pages?|screens?|sections?|products?|items?|users?)\b", re.I)
_MULT = {"k": 1e3, "m": 1e6, "lakh": 1e5, "lakhs": 1e5, "lac": 1e5, "lacs": 1e5, "crore": 1e7, "crores": 1e7}
_CUR = {"₹": "INR", "rs": "INR", "rs.": "INR", "inr": "INR", "rupees": "INR", "$": "USD", "usd": "USD", "dollars": "USD", "€": "EUR", "eur": "EUR", "£": "GBP", "gbp": "GBP"}


def budgets(text: str) -> list[dict]:
    date_spans = [(m.start(), m.end()) for m in _DATE_ABS.finditer(text)]
    out = []
    for m in _AMOUNT.finditer(text):
        if any(s <= m.start("num") < e for s, e in date_spans):
            continue
        cur = (m.group("cur") or m.group("cur2") or "").lower()
        unit = (m.group("unit") or "").lower()
        before_ctx = text[max(0, m.start() - 22): m.start()]
        near_money_word = bool(re.search(r"(?:budget|pay|spend|afford)\W+(?:\w+\W+){0,2}$", before_ctx, re.I))
        digits = m.group("num").replace(",", "")
        if not (cur or unit or near_money_word):
            continue
        if not cur and not unit and (len(digits) < 4 or 1990 <= int(float(digits)) <= 2100 and len(digits) == 4 and not near_money_word):
            continue
        value = float(digits) * _MULT.get(unit, 1)
        out.append({"value": value, "currency": _CUR.get(cur, "INR"), "quote": text[m.start():m.end()].strip(" ,.;")})
    return out


def deadlines(text: str) -> list[dict]:
    out = []
    for m in _DATE_ABS.finditer(text):
        g = m.groupdict()
        try:
            if g["m1"]: mo, d, y = MONTHS[g["m1"].lower()], int(g["d1"]), g["y1"]
            elif g["m2"]: mo, d, y = MONTHS[g["m2"].lower()], int(g["d2"]), g["y2"]
            elif g["y3"]: mo, d, y = int(g["m3"]), int(g["d3"]), g["y3"]
            else: mo, d, y = int(g["m4"]), int(g["d4"]), g["y4"]
            y = int(y) if y else None
            if y is not None and y < 100: y += 2000
            out.append({"date": date(y or 2000, mo, d).toordinal() if y else None, "label": (mo, d, y), "quote": text[m.start():m.end()].strip(), "start": m.start()})
        except ValueError:
            continue
    for m in _DATE_REL.finditer(text):
        n, u = int(m.group("n")), m.group("u").lower()
        days = n * (1 if u.startswith("day") else 7 if u.startswith("week") else 30)
        out.append({"date": None, "rel_days": days, "quote": text[m.start():m.end()].strip(), "start": m.start()})
    return out


def launch_date(text: str) -> dict | None:
    """The date the project must be live. A message can hold other dates (content handover, approval windows),
    so one introduced by "live", "launch", "deadline" or "due" wins. Otherwise the last date mentioned is used."""
    found = deadlines(text)
    launch = [d for d in found if _LAUNCH.search(text[: d["start"]])]
    return (launch or found or [None])[-1]


def sizes(text: str) -> dict[str, dict]:
    out = {}
    for m in _SIZE.finditer(text):
        kind = {"pages": "pages", "page": "pages", "screens": "pages", "screen": "pages", "sections": "pages", "section": "pages",
                "products": "products", "product": "products", "items": "products", "item": "products", "users": "users", "user": "users"}[m.group("what").lower()]
        out[kind] = {"n": int(m.group("n")), "quote": text[m.start():m.end()].strip()}
    return out


def features(text: str) -> dict[str, str]:
    return {name: text[m.start():m.end()] for name, pat in FEATURES.items() if (m := re.search(pat, text, re.I))}


def removed_features(text: str) -> dict[str, str]:
    out = {}
    for m in REMOVAL.finditer(text):
        phrase = m.group(1).strip()
        for name, pat in FEATURES.items():
            if re.search(pat, phrase, re.I):
                out[name] = text[m.start():m.end()].strip()
    return out


def _fmt_money(b: dict) -> str:
    return b["quote"]


def compare(before: str, after: str) -> dict:
    changes: list[dict] = []
    bb, ab = budgets(before), budgets(after)
    if bb and ab:
        b, a = bb[-1], ab[-1]
        if b["currency"] != a["currency"]:
            changes.append({"kind": "budget", "title": "Budget currency changed", "before": b["quote"], "after": a["quote"], "severity": "High", "scope_risk": False})
        elif b["value"] != a["value"]:
            lower = a["value"] < b["value"]
            pct = round(abs(a["value"] - b["value"]) / b["value"] * 100)
            changes.append({"kind": "budget", "title": f"Budget {'reduced' if lower else 'increased'} by {pct}%", "before": b["quote"], "after": a["quote"],
                            "severity": "High" if lower else "Medium", "scope_risk": lower})
    b, a = launch_date(before), launch_date(after)
    if b and a:
        if b["date"] and a["date"] and b["date"] != a["date"]:
            days = a["date"] - b["date"]
            earlier = days < 0
            changes.append({"kind": "deadline", "title": f"Deadline moved {abs(days)} days {'earlier' if earlier else 'later'}", "before": b["quote"], "after": a["quote"],
                            "severity": "High" if earlier else "Medium", "scope_risk": earlier})
        elif b.get("rel_days") and a.get("rel_days") and b["rel_days"] != a["rel_days"]:
            earlier = a["rel_days"] < b["rel_days"]
            changes.append({"kind": "deadline", "title": f"Deadline moved {'earlier' if earlier else 'later'}", "before": b["quote"], "after": a["quote"],
                            "severity": "High" if earlier else "Medium", "scope_risk": earlier})
    bs, as_ = sizes(before), sizes(after)
    for kind in ("pages", "products", "users"):
        if kind in bs and kind in as_ and bs[kind]["n"] != as_[kind]["n"]:
            grew = as_[kind]["n"] > bs[kind]["n"]
            changes.append({"kind": kind, "title": f"{kind.capitalize()} {'increased' if grew else 'reduced'}: {bs[kind]['n']} to {as_[kind]['n']}",
                            "before": bs[kind]["quote"], "after": as_[kind]["quote"], "severity": "High" if grew else "Low", "scope_risk": grew})
    bf, af = features(before), features(after)
    gone = removed_features(after)
    cue = bool(CUES.search(after))
    for name, quote in af.items():
        if name not in bf and name not in gone:
            changes.append({"kind": "feature_added", "title": f"New feature: {name}", "before": None, "after": quote, "severity": "High" if cue else "Medium", "scope_risk": True})
    for name, quote in gone.items():
        if name in bf:
            changes.append({"kind": "feature_removed", "title": f"Feature dropped: {name}", "before": bf[name], "after": quote, "severity": "Low", "scope_risk": False})
    growth = [c for c in changes if c["scope_risk"]]
    budget_up = any(c["kind"] == "budget" and "increased" in c["title"] for c in changes)
    deadline_later = any(c["kind"] == "deadline" and "later" in c["title"] for c in changes)
    grew_scope = any(c["kind"] in ("feature_added", "pages", "products", "users") and c["scope_risk"] for c in changes)
    creep = grew_scope and not (budget_up or deadline_later)
    squeeze = [c for c in changes if c["kind"] in ("budget", "deadline") and c["scope_risk"]]
    warning = None
    if squeeze and grew_scope:
        warning = "Budget or deadline got tighter while the scope grew. Re-quote before accepting."
    elif creep:
        warning = "Scope grew without a matching change in budget or deadline. Agree the extra work in writing before you continue."
    elif squeeze:
        warning = "Budget or deadline got tighter. Check the quote still holds."
    verdict = "Scope creep warning" if warning and (creep or (squeeze and grew_scope)) else "Changes found" if changes else "No changes"
    return {"changes": changes, "verdict": verdict, "warning": warning, "counts": {"total": len(changes), "scope_risk": len(growth)}}
