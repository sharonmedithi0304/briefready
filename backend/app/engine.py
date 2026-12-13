"""Turns untrusted candidates into verified points. Status, risk, and compound risk intelligence are decided here."""
import re

from .rules import (
    CATEGORIES,
    COMPLEX_FEATURE_TERMS,
    SIMPLE_STYLE_TERMS,
    URGENT_DEADLINE_TERMS,
    VAGUE_QUESTIONS,
    VAGUE_TERMS,
    risk,
)
from .verify import find_all_spans, find_span

RANK = {"High": 0, "Medium": 1, "Low": 2}
_HEDGE_WORDS = re.compile(
    r"\b(?:maybe|not sure|unsure|tbd|depends|rough|roughly|ballpark|cheap|affordable|tight|flexible|fair|negotiable|guess|between)\b",
    re.IGNORECASE,
)
_CONCRETE_BUDGET = re.compile(
    r"(?:\d[\d,]*(?:\.\d+)?\s*(?:[kKmM]|thousands?|lakhs?|crores?|millions?|inr|usd|eur|gbp|rs\.?|rupees|dollars|bucks)?|"
    r"\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\s*"
    r"(?:k|thousands?|lakhs?|crores?|hundred|million)\b)",
    re.IGNORECASE,
)
_CONCRETE_SCOPE = re.compile(
    r"\b(?:\d+|one|single|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(?:pages?|screens?)\b",
    re.IGNORECASE,
)
_CONCRETE_DATE = re.compile(
    r"\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}/\d{1,2}/\d{2,4}|"
    r"\d{1,2}(?:st|nd|rd|th)?(?:\s+of)?\s+(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)|"
    r"(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\s+\d{1,2}(?:st|nd|rd|th)?)\b",
    re.IGNORECASE,
)


def _is_concrete_override(category: str, exact: str) -> bool:
    """Confirm numeric/voice-dictated budgets, page counts, or calendar dates when unhedged."""
    if _HEDGE_WORDS.search(exact):
        return False
    if category == "budget":
        return bool(_CONCRETE_BUDGET.search(exact))
    if category == "scope":
        return bool(_CONCRETE_SCOPE.search(exact))
    if category == "deadline":
        return bool(_CONCRETE_DATE.search(exact))
    return False
PRICE_ASK = re.compile(
    r"[^.!?\n]*\b("
    r"(give|send)\s+(us|me)\s+(a\s+|an\s+)?(price|quote|estimate)|"
    r"(looking\s+for|need)\s+(a\s+|an\s+)?(price|quote|estimate)|"
    r"how\s+much(\s+would|\s+will|\s+does)?|"
    r"what\s+(would|will|does)\s+(it|this)\s+cost|"
    r"what('?s|\s+is)\s+the\s+(price|cost|estimate)|"
    r"rough\s+estimate|ballpark(\s+(cost|price|estimate|figure))?"
    r")\b[^.!?\n]*[.!?]*",
    re.IGNORECASE,
)


def _vague_in(text: str):
    """Yield (term, info, span) for all vague terms found in text, longest terms first without overlap."""
    covered: list[tuple[str, tuple[int, int]]] = []
    for term in sorted(VAGUE_TERMS, key=len, reverse=True):
        info = VAGUE_TERMS[term]
        category = info[0]
        for span in find_all_spans(text, term):
            if any(c == category and s <= span[0] and span[1] <= e for c, (s, e) in covered):
                continue
            covered.append((category, span))
            yield term, info, span


def _is_resolved(point: dict) -> bool:
    return point.get("status") == "confirmed" or bool((point.get("answer") or "").strip())


def _point(
    category: str,
    status: str,
    quote: str | None = None,
    span: tuple[int, int] | None = None,
    scores: tuple[int, int, int] | None = None,
    note: str = "",
    question: str | None = None,
    risk_factors: list[str] | None = None,
) -> dict:
    raw_scores = scores or CATEGORIES[category][1]
    effective_scores = (1, 1, 1) if status == "confirmed" else raw_scores
    level = "Low" if status == "confirmed" else risk(effective_scores)
    factors = list(risk_factors or [])
    if not factors:
        if status == "confirmed":
            factors.append("Explicitly stated in the request")
        elif status == "missing":
            factors.append("Not mentioned in the request")
            if effective_scores[2] >= 3:
                factors.append("Directly affects project pricing")
            if effective_scores[0] >= 3:
                factors.append("High impact on overall scope")
        else:
            if effective_scores[1] >= 3:
                factors.append("Cannot be verified or measured objectively")
            if effective_scores[2] >= 3:
                factors.append("High pricing sensitivity until clarified")
            if effective_scores[0] >= 3:
                factors.append("High scope impact")

    return {
        "category": category,
        "title": CATEGORIES[category][0],
        "status": status,
        "quotes": [quote] if quote else [],
        "spans": [list(span)] if span else [],
        "asked": None,
        "asked_span": None,
        "risk": level,
        "risk_score": sum(effective_scores),
        "scores": dict(zip(("scope", "unverifiable", "pricing"), effective_scores)),
        "risk_factors": factors,
        "question": None if status == "confirmed" else (question or CATEGORIES[category][2]),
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
        if (
            category == "budget"
            and ask
            and span[0] < ask.end()
            and span[1] > ask.start()
            and not any(c.isdigit() for c in quote)
        ):
            continue  # asking for a price does not state a budget
        if (category, span) in seen:
            continue
        seen.add((category, span))
        exact = text[span[0]:span[1]]
        vague = [t for t, (cat, _), _ in _vague_in(exact) if cat == category]
        if vague:
            term = vague[0]
            points.append(
                _point(
                    category,
                    "unclear",
                    exact,
                    span,
                    VAGUE_TERMS[term][1],
                    f"'{term}' cannot be measured.",
                    question=VAGUE_QUESTIONS.get(term),
                    risk_factors=[f"Vague qualifier '{term}' prevents accurate scoping"],
                )
            )
        elif item.get("vague") is True and not _is_concrete_override(category, exact):
            model_reason = item.get("reason")
            note = model_reason.strip() if isinstance(model_reason, str) and model_reason.strip() else "Stated, but not specific."
            points.append(
                _point(
                    category,
                    "unclear",
                    exact,
                    span,
                    note=note,
                    risk_factors=[f"Ambiguous wording: '{exact}'"],
                )
            )
        else:
            points.append(_point(category, "confirmed", exact, span))

    # Vague terms are flagged even if the model overlooked them.
    for term, (category, scores), span in _vague_in(text):
        if any(p["category"] == category and any(s <= span[0] and span[1] <= e for s, e in p["spans"]) for p in points):
            continue
        points.append(
            _point(
                category,
                "unclear",
                text[span[0]:span[1]],
                span,
                scores,
                f"'{term}' cannot be measured.",
                question=VAGUE_QUESTIONS.get(term),
                risk_factors=[f"Vague qualifier '{term}' prevents accurate scoping"],
            )
        )

    # "login" cannot be confirmed when it is only part of an unclear "custom login".
    unclear = [(p["category"], s) for p in points if p["status"] == "unclear" for s in p["spans"]]
    points = [
        p
        for p in points
        if not (
            p["status"] == "confirmed"
            and any(c == p["category"] and s[0] <= p["spans"][0][0] and p["spans"][0][1] <= s[1] for c, s in unclear)
        )
    ]

    covered = {p["category"] for p in points}
    points += [_point(c, "missing", note="The request never settles this.") for c in CATEGORIES if c not in covered]
    points = merge(points)

    budget = next((p for p in points if p["category"] == "budget" and p["status"] == "missing"), None)
    if ask and budget:
        start = ask.start() + len(ask.group()) - len(ask.group().lstrip())
        budget["asked"] = text[start:ask.end()].strip()
        budget["asked_span"] = [start, start + len(budget["asked"])]
        budget["note"] = "The client asks for a price but states no budget."
        budget["risk_factors"] = list(dict.fromkeys(budget["risk_factors"] + ["Client asked for a quote without stating a budget"]))

    unclaimed_sentences = unclaimed(text, points)
    risk_profile = compute_risk_profile(points, unclaimed_sentences)
    _annotate_compound_factors(points, risk_profile["compound_risks"])

    points.sort(key=lambda p: (RANK[p["risk"]], p["status"] != "missing", p["category"]))
    for number, point in enumerate(points, 1):
        point["id"] = f"p{number}"
    # Recompute top_blockers with assigned point IDs.
    risk_profile["top_blockers"] = _top_blockers(points)

    return {
        "points": points,
        "unclaimed": unclaimed_sentences,
        "rejected": len(discarded),
        "discarded": discarded,
        "risk_profile": risk_profile,
    }


def merge(points: list[dict]) -> list[dict]:
    """One card per category and status, keeping every verified quote."""
    groups: dict[tuple, dict] = {}
    for point in points:
        first = groups.setdefault((point["category"], point["status"]), point)
        if first is point:
            continue
        pairs = sorted(set(zip(map(tuple, first["spans"] + point["spans"]), first["quotes"] + point["quotes"])))
        first["spans"] = [list(s) for s, _ in pairs]
        first["quotes"] = [q for _, q in pairs]
        first["note"] = " ".join(dict.fromkeys(filter(None, [first["note"], point["note"]])))
        first["risk_factors"] = list(dict.fromkeys(first["risk_factors"] + point["risk_factors"]))
        if RANK[point["risk"]] < RANK[first["risk"]]:
            first["risk"], first["scores"] = point["risk"], point["scores"]
            first["risk_score"] = point["risk_score"]
        default_q = CATEGORIES[first["category"]][2]
        if first["question"] == default_q and point["question"] and point["question"] != default_q:
            first["question"] = point["question"]

    # Compounding ambiguity within the same unclear category raises estimation variance.
    for point in groups.values():
        if point["status"] == "unclear" and len(point["quotes"]) >= 2:
            s = point["scores"]
            bumped = (s["scope"], s["unverifiable"], min(3, s["pricing"] + 1))
            if sum(bumped) > point["risk_score"]:
                point["scores"] = dict(zip(("scope", "unverifiable", "pricing"), bumped))
                point["risk_score"] = sum(bumped)
                point["risk"] = risk(bumped)
            factor = f"Multiple unclear items ({len(point['quotes'])}) compound estimation variance"
            if factor not in point["risk_factors"]:
                point["risk_factors"].append(factor)
    return list(groups.values())


def unclaimed(text: str, points: list[dict]) -> list[str]:
    """Sentences no point quotes, ignoring greetings and sign-offs."""
    spans = [s for p in points for s in p.get("spans", [])]
    spans += [p["asked_span"] for p in points if p.get("asked_span")]
    result = []
    for match in re.finditer(r"[^.!?\n]+[.!?]*", text):
        sentence = match.group().strip()
        words = re.findall(r"[^\W_]+", sentence.lower())
        if not words or (len(words) <= 3 and words[0] in {"hi", "hello", "hey", "thanks", "thank", "regards", "best"}):
            continue
        if not any(s < match.end() and e > match.start() for s, e in spans):
            result.append(sentence)
    return result


def _by_category(points: list[dict]) -> dict[str, list[dict]]:
    grouped: dict[str, list[dict]] = {}
    for p in points:
        grouped.setdefault(p["category"], []).append(p)
    return grouped


def _lower_quotes(items: list[dict]) -> set[str]:
    return {q.lower() for p in items for q in p.get("quotes", [])}


def _detect_compound_risks(points: list[dict], unclaimed_sentences: list[str]) -> list[dict]:
    by_cat = _by_category(points)
    alerts: list[dict] = []

    def unresolved(cat: str) -> list[dict]:
        return [p for p in by_cat.get(cat, []) if not _is_resolved(p)]

    budget_open = unresolved("budget")
    scope_open = unresolved("scope")
    features_open = unresolved("features")
    deadline_open = unresolved("deadline")
    content_open = unresolved("content")
    style_open = unresolved("visual_style")
    dod_open = unresolved("definition_of_done")
    resp_open = unresolved("responsibilities")
    deliverables_all = by_cat.get("deliverables", [])

    # 1. Blind quote trap: asking for price or missing budget while core drivers are unsettled.
    asked_price = any(p.get("asked") for p in by_cat.get("budget", []))
    open_drivers = [c for c in ("deliverables", "scope", "features", "deadline") if unresolved(c)]
    if budget_open and (asked_price or len(open_drivers) >= 2):
        detail = (
            "Client asked for pricing without stating a budget while "
            if asked_price
            else "Budget is unsettled while "
        ) + (f"{', '.join(open_drivers)} remain open." if open_drivers else "scope is still open.")
        alerts.append(
            {
                "id": "blind_quote_trap",
                "title": "Blind quote trap",
                "severity": "High",
                "categories": ["budget", *open_drivers],
                "detail": detail,
                "action": "Share a ballpark range only after locking down open scope/timeline drivers, or quote a discovery phase first.",
            }
        )

    # 2. Schedule vs. scope crunch: urgent/vague deadline combined with complex or uncounted work.
    deadline_quotes = _lower_quotes(deadline_open)
    feature_quotes_all = _lower_quotes(by_cat.get("features", []))
    urgent = bool(deadline_quotes & URGENT_DEADLINE_TERMS)
    complex_features = sorted(feature_quotes_all & COMPLEX_FEATURE_TERMS)
    if urgent and (scope_open or features_open or content_open or complex_features):
        drivers = []
        if complex_features:
            drivers.append(f"complex features ({', '.join(complex_features[:3])})")
        if scope_open:
            drivers.append("uncounted pages/screens")
        if content_open:
            drivers.append("unsettled client content")
        alerts.append(
            {
                "id": "schedule_crunch",
                "title": "Schedule vs. scope crunch",
                "severity": "High",
                "categories": ["deadline", *([c for c in ("scope", "features", "content") if unresolved(c)])],
                "detail": f"Urgent timeline ({', '.join(sorted(deadline_quotes))}) collides with {' and '.join(drivers)}.",
                "action": "Confirm an exact launch date and define a phased MVP before committing to a rush schedule.",
            }
        )

    # 3. Expectation mismatch: 'simple' / 'minimal' paired with complex capabilities.
    style_quotes = _lower_quotes(style_open) | _lower_quotes(by_cat.get("visual_style", []))
    simple_words = sorted(style_quotes & SIMPLE_STYLE_TERMS)
    if simple_words and (complex_features or len(feature_quotes_all) >= 3):
        alerts.append(
            {
                "id": "expectation_mismatch",
                "title": "Expectation mismatch",
                "severity": "High",
                "categories": ["visual_style", "features"],
                "detail": (
                    f"Request describes the project as {', '.join(simple_words)} "
                    f"but includes {', '.join(complex_features[:4] or sorted(feature_quotes_all)[:4])}."
                ),
                "action": "Align early on whether 'simple' applies only to the UI look or to feature complexity too.",
            }
        )

    # 4. Content dependency blocker: content missing/delayed alongside a deadline or deliverable.
    content_quotes = _lower_quotes(content_open)
    if content_open and (by_cat.get("deadline") or any(p.get("status") == "confirmed" for p in deliverables_all)):
        delayed = any(q in content_quotes for q in ("later", "when ready", "not ready yet"))
        alerts.append(
            {
                "id": "content_dependency_blocker",
                "title": "Content dependency blocker",
                "severity": "High" if (delayed and urgent) else "Medium",
                "categories": ["content", "deadline"],
                "detail": "Client content/assets are unsettled"
                + (" (explicitly deferred to later)" if delayed else "")
                + ", which can stall build and launch milestones.",
                "action": "Tie delivery milestones to a firm content-freeze date and clarify who writes copy/supplies media.",
            }
        )

    # 5. Unbounded scope: both pages/screens and features are unresolved.
    if scope_open and features_open:
        alerts.append(
            {
                "id": "unbounded_scope",
                "title": "Unbounded scope",
                "severity": "High",
                "categories": ["scope", "features"],
                "detail": "Neither page/screen count nor concrete feature behavior is settled.",
                "action": "List exact pages/screens and user flows before estimating hours.",
            }
        )

    # 6. Missing acceptance criteria & ownership.
    dod_missing = any(p.get("status") == "missing" for p in dod_open)
    resp_missing = any(p.get("status") == "missing" for p in resp_open)
    if dod_missing and resp_missing and (deliverables_all or by_cat.get("features")):
        alerts.append(
            {
                "id": "missing_acceptance_criteria",
                "title": "Missing acceptance & ownership",
                "severity": "Medium",
                "categories": ["definition_of_done", "responsibilities"],
                "detail": "Both definition of done and hosting/maintenance responsibilities are missing.",
                "action": "Specify sign-off criteria, browser/device support, and who owns hosting/domain/maintenance.",
            }
        )

    # 7. Budget vs complexity tension.
    budget_quotes = _lower_quotes(budget_open)
    low_budget_terms = {"cheap", "affordable", "low budget", "budget-friendly", "reasonable"}
    if (budget_quotes & low_budget_terms) and (complex_features or urgent):
        alerts.append(
            {
                "id": "low_budget_high_scope",
                "title": "Budget vs. complexity tension",
                "severity": "High",
                "categories": ["budget", "features"],
                "detail": f"Cost-sensitive wording ({', '.join(sorted(budget_quotes & low_budget_terms))}) conflicts with demanding scope or urgency.",
                "action": "Establish the hard budget ceiling first and cut or phase high-cost features to fit.",
            }
        )

    # 8. Uncaptured scope sentences.
    if unclaimed_sentences:
        alerts.append(
            {
                "id": "uncaptured_scope",
                "title": "Uncaptured request details",
                "severity": "Medium",
                "categories": [],
                "detail": f"{len(unclaimed_sentences)} sentence(s) were not mapped to any brief category and may hide extra scope.",
                "action": "Review the unmapped sentences and confirm whether they add deliverables or constraints.",
            }
        )

    alerts.sort(key=lambda a: RANK.get(a["severity"], 2))
    return alerts


def _annotate_compound_factors(points: list[dict], compound_risks: list[dict]) -> None:
    for alert in compound_risks:
        for point in points:
            if _is_resolved(point):
                continue
            if point["category"] in alert["categories"]:
                msg = f"Compound risk: {alert['title']}"
                if msg not in point["risk_factors"]:
                    point["risk_factors"].append(msg)


def _top_blockers(points: list[dict]) -> list[dict]:
    open_points = [p for p in points if not _is_resolved(p)]
    open_points.sort(key=lambda p: (RANK[p["risk"]], p.get("status") != "missing", -p.get("risk_score", 0)))
    return [
        {
            "id": p.get("id", ""),
            "category": p["category"],
            "title": p["title"],
            "risk": p["risk"],
            "status": p["status"],
            "question": p.get("question"),
        }
        for p in open_points[:3]
    ]


def compute_risk_profile(points: list[dict], unclaimed_sentences: list[str] | None = None) -> dict:
    unclaimed_list = list(unclaimed_sentences or [])
    compound_risks = _detect_compound_risks(points, unclaimed_list)

    resolved_count = sum(1 for p in points if _is_resolved(p))
    confirmed_count = sum(1 for p in points if p.get("status") == "confirmed")
    unclear_count = sum(1 for p in points if p.get("status") == "unclear")
    missing_count = sum(1 for p in points if p.get("status") == "missing")
    open_points = [p for p in points if not _is_resolved(p)]

    high_open = sum(1 for p in open_points if p.get("risk") == "High")
    medium_open = sum(1 for p in open_points if p.get("risk") == "Medium")
    low_open = sum(1 for p in open_points if p.get("risk") == "Low")

    weight_map = {"High": 3, "Medium": 2, "Low": 1}
    total_weight = sum(weight_map.get(p.get("risk", "Medium"), 2) for p in points) or 1
    resolved_weight = sum(weight_map.get(p.get("risk", "Medium"), 2) for p in points if _is_resolved(p))
    unclaimed_penalty = min(15, 5 * len(unclaimed_list))
    readiness_score = max(0, min(100, round((100 * resolved_weight) / total_weight) - (unclaimed_penalty if resolved_weight < total_weight or unclaimed_list else 0)))

    max_risk = max(1, len(points) * 9)
    raw_risk = sum(p.get("risk_score", 3) for p in open_points) + sum(
        8 if c["severity"] == "High" else 4 for c in compound_risks
    )
    total_risk_score = min(100, round((100 * raw_risk) / max_risk))

    has_high_compound = any(c["severity"] == "High" for c in compound_risks)
    has_med_compound = any(c["severity"] == "Medium" for c in compound_risks)
    if high_open > 0 or has_high_compound:
        overall_risk = "High"
    elif medium_open > 0 or has_med_compound:
        overall_risk = "Medium"
    else:
        overall_risk = "Low"

    if overall_risk == "High" and (readiness_score < 60 or has_high_compound):
        quote_confidence = "Do not quote blind"
    elif overall_risk != "Low" or readiness_score < 85:
        quote_confidence = "Clarify before quoting"
    else:
        quote_confidence = "Safe to quote"

    return {
        "overall_risk": overall_risk,
        "readiness_score": readiness_score,
        "total_risk_score": total_risk_score,
        "quote_confidence": quote_confidence,
        "counts": {
            "confirmed": confirmed_count,
            "unclear": unclear_count,
            "missing": missing_count,
            "resolved": resolved_count,
            "unresolved": len(open_points),
            "high": high_open,
            "medium": medium_open,
            "low": low_open,
        },
        "compound_risks": compound_risks,
        "top_blockers": _top_blockers(points),
    }


def rescore(points: list[dict], text: str = "", unclaimed_sentences: list[str] | None = None) -> dict:
    """Recompute risk intelligence after user edits or answers on points."""
    normalized_points = []
    for p in points:
        item = dict(p)
        category = item.get("category", "")
        status = item.get("status", "missing")
        if _is_resolved(item):
            item["risk"] = "Low"
            item["risk_score"] = 3
            item["scores"] = {"scope": 1, "unverifiable": 1, "pricing": 1}
        elif category in CATEGORIES:
            scores = item.get("scores")
            if isinstance(scores, dict) and all(k in scores for k in ("scope", "unverifiable", "pricing")):
                tup = (int(scores["scope"]), int(scores["unverifiable"]), int(scores["pricing"]))
            else:
                tup = CATEGORIES[category][1]
            item["risk_score"] = sum(tup)
            if status in ("unclear", "missing"):
                item["risk"] = risk(tup)
        normalized_points.append(item)

    unclaimed_list = unclaimed_sentences if unclaimed_sentences is not None else (unclaimed(text, normalized_points) if text else [])
    profile = compute_risk_profile(normalized_points, unclaimed_list)
    return {
        "points": normalized_points,
        "unclaimed": unclaimed_list,
        "risk_profile": profile,
    }
