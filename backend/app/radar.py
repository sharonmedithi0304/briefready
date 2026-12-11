"""Project-type omission radar.

Detects what kind of project a request describes, then checks it against a checklist for that type.
Every "present" item carries an exact substring of the client's text as evidence, so nothing is claimed
that the client did not write. Missing items are things the client did not say, with a ready question.
Deterministic: no model call.
"""
import re

HIGH, MEDIUM, LOW = "High", "Medium", "Low"

TYPES: dict[str, dict] = {
    "ecommerce": {
        "label": "Online shop",
        "signals": r"\b(?:online (?:shop|store)|e-?commerce|webshop|sell(?:ing)? (?:online|products)|products?|catalogue|catalog|cart|checkout|shopify|woocommerce)\b",
        "checklist": [
            ("payment", "Payments", HIGH, r"\b(?:payments?|razorpay|stripe|paypal|upi|checkout|cash on delivery|cod|gateway|cards?)\b", "Which payment methods and gateway (UPI, cards, COD) must checkout support?"),
            ("shipping", "Shipping and delivery", HIGH, r"\b(?:shipping|ships?|shipped|delivery|deliver|courier|dispatch|pin ?codes?|shiprocket|logistics)\b", "Where do you ship, who handles couriers, and how is delivery cost charged?"),
            ("returns", "Returns and refunds", MEDIUM, r"\b(?:returns?|refunds?|exchanges?|cancell?ations?)\b", "What is the returns and refund policy the shop must enforce?"),
            ("catalog", "Product catalogue size", HIGH, r"\b\d+\s*(?:\+\s*)?(?:products?|items?|skus?|product pages?)\b|\b(?:product pages?|catalogue|catalog)\b", "How many products at launch, and who uploads them?"),
            ("admin", "Order and stock management", MEDIUM, r"\b(?:admin|inventory|stock|order management|manage orders|dashboard)\b", "How will you manage orders and stock after launch?"),
            ("tax", "Tax and invoices", MEDIUM, r"\b(?:gst|tax(?:es)?|invoices?|vat)\b", "Do orders need GST or tax invoices?"),
            ("accounts", "Customer accounts or guest checkout", LOW, r"\b(?:login|log in|sign ?up|accounts?|guest checkout|register)\b", "Do customers need accounts, or is guest checkout enough?"),
        ],
    },
    "saas": {
        "label": "SaaS / web app",
        "signals": r"\b(?:saas|subscription|multi-?tenant|workspace|b2b|web app|crm|erp|platform|software|portal|dashboard|analytics)\b",
        "checklist": [
            ("auth", "Login and sign-up", HIGH, r"\b(?:log ?in|sign ?in|sign ?up|sso|oauth|google login|authentication|auth|passwords?)\b", "How do users sign up and log in (email, Google, SSO)?"),
            ("roles", "Roles and permissions", HIGH, r"\b(?:roles?|permissions?|admins?|team members?|user levels?|access control)\b", "What user roles exist and what can each one do?"),
            ("data", "Data ownership and storage", HIGH, r"\b(?:data|database|export|delete|retention|ownership|privacy|gdpr|backups?)\b", "Who owns the data, where is it stored, and can users export or delete it?"),
            ("billing", "Pricing and billing", MEDIUM, r"\b(?:subscriptions?|billing|plans?|pricing|stripe|free trial|invoices?|payments?)\b", "Is there paid access, and how is billing handled?"),
            ("scale", "Users and scale", MEDIUM, r"\b\d[\d,]*\s*(?:\+\s*)?(?:users?|customers?|tenants?|organi[sz]ations?|workspaces?)\b|\b(?:scalable|scale)\b", "How many users or organisations at launch and in a year?"),
            ("integrations", "Integrations and API", LOW, r"\b(?:api|integrations?|webhooks?|zapier|third[- ]party)\b", "Which outside systems must it connect to?"),
            ("hosting", "Hosting and deployment", LOW, r"\b(?:aws|azure|gcp|vercel|render|hosting|hosted|deploy(?:ment)?|cloud)\b", "Where is it hosted and who owns the accounts?"),
        ],
    },
    "mobile_app": {
        "label": "Mobile app",
        "signals": r"\b(?:mobile app|android|ios|iphone|flutter|react native|play store|app store|apk|app for)\b",
        "checklist": [
            ("platform", "Platforms", HIGH, r"\b(?:android|ios|iphone|both|cross-?platform|flutter|react native)\b", "Android, iOS or both?"),
            ("auth", "Login and accounts", HIGH, r"\b(?:log ?in|sign ?in|sign ?up|otp|accounts?|authentication|google login)\b", "How do users sign up and log in (phone OTP, email, Google)?"),
            ("backend", "Backend and data", HIGH, r"\b(?:backend|api|database|server|firebase|supabase|cloud)\b", "Is there a backend and database, and who builds and hosts it?"),
            ("publish", "Store publishing", MEDIUM, r"\b(?:play store|app store|publish(?:ed|ing)?|release|apk|testflight)\b", "Who owns the developer accounts and publishes to the stores?"),
            ("notifications", "Push notifications", LOW, r"\b(?:push notifications?|notifications?|alerts?|reminders?)\b", "Are push notifications needed, and for what events?"),
            ("offline", "Offline use", LOW, r"\b(?:offline|no internet|sync)\b", "Must the app work without internet?"),
        ],
    },
    "local_business": {
        "label": "Local business website",
        "signals": r"\b(?:bakery|cafe|café|restaurant|salon|clinic|gym|studio|boutique|shop|school|coaching|hotel|spa|our business|local business|brochure)\b",
        "checklist": [
            ("contact", "Contact and location", HIGH, r"\b(?:contact|address|location|map|google maps|phone|whatsapp|call|email)\b", "What contact details, address and map should be shown?"),
            ("pages", "Pages and sections", HIGH, r"\b\d+\s*(?:pages?|sections?)\b|\b(?:home|about|services|menu|gallery|pricing|contact)\s*page\b|\b(?:pages?|sections?)\b", "Which pages or sections are needed?"),
            ("content", "Photos, logo and text", HIGH, r"\b(?:photos?|images?|logo|content|copy|text|videos?|brand(?:ing)?)\b", "Who provides photos, logo and text, and by when?"),
            ("booking", "Booking or ordering", MEDIUM, r"\b(?:book(?:ing)?|appointments?|reservations?|orders?|enquir(?:y|ies)|inquir(?:y|ies)|contact form)\b", "Do customers book, order or just enquire?"),
            ("domain", "Domain and hosting", MEDIUM, r"\b(?:domain|hosting|hosted|\.com|\.in|dns)\b", "Do you already own a domain and hosting?"),
            ("seo", "Google listing and SEO", LOW, r"\b(?:seo|google business|google listing|search ranking)\b", "Do you want Google Business and basic SEO set up?"),
        ],
    },
    "portfolio": {
        "label": "Portfolio site",
        "signals": r"\b(?:portfolio|personal (?:site|website)|my work|resume|résumé|cv|case studies|showcase)\b",
        "checklist": [
            ("projects", "Projects or work to show", HIGH, r"\b(?:projects?|case studies|work samples?|works?|showcase|gallery)\b", "Which projects or work samples go on the site, and how many?"),
            ("about", "About and resume", MEDIUM, r"\b(?:about(?: me| page)?|bio|resume|résumé|cv|story)\b", "Do you want an about section and a downloadable resume?"),
            ("contact", "Contact method", MEDIUM, r"\b(?:contact|email|linkedin|github|form|socials?)\b", "How should visitors contact you?"),
            ("brand", "Design reference or brand", MEDIUM, r"\b(?:logo|colou?rs?|reference|inspiration|example sites?|fonts?|style guide)\b", "Any logo, colours or reference sites to follow?"),
            ("domain", "Domain and hosting", LOW, r"\b(?:domain|hosting|hosted|vercel|netlify|github pages|\.com|\.dev|\.in)\b", "Do you have a domain, and where will it be hosted?"),
        ],
    },
}

_ORDER = ["ecommerce", "saas", "mobile_app", "portfolio", "local_business"]  # tie-break, most specific first


def _first(pattern: str, text: str) -> str | None:
    m = re.search(pattern, text, re.I)
    return text[m.start():m.end()] if m else None


MAINTENANCE = re.compile(r"\b(?:fix|bug|broken|crash(?:es|ing)?|error|not working|issue with)\b", re.I)
BUILD = re.compile(r"\b(?:build|create|make|develop|design|need an?|want an?|set up|launch)\b", re.I)


def detect_type(text: str) -> tuple[str | None, dict[str, int]]:
    if MAINTENANCE.search(text) and not BUILD.search(text):
        return None, {k: 0 for k in TYPES}
    scores = {k: len(re.findall(t["signals"], text, re.I)) for k, t in TYPES.items()}
    # A shop that sells goods online is a shop, not just a local business.
    if scores["ecommerce"] >= 1 and scores["local_business"] >= 1 and re.search(r"\b(?:sell|order online|checkout|cart|products?)\b", text, re.I):
        scores["ecommerce"] += 1
    best = max(scores.values())
    if best == 0:
        return None, scores
    for k in _ORDER:
        if scores[k] == best:
            return k, scores
    return None, scores


def radar(text: str) -> dict:
    kind, scores = detect_type(text)
    if not kind:
        return {"type": None, "label": "Project type not clear", "confidence": "none", "scores": scores,
                "items": [], "missing": [], "alert": "Unknown",
                "note": "The request does not say what kind of project it is. Ask the client first."}
    spec = TYPES[kind]
    items = []
    for cid, label, severity, pattern, question in spec["checklist"]:
        evidence = _first(pattern, text)
        items.append({"id": cid, "label": label, "severity": severity, "present": evidence is not None,
                      "evidence": evidence, "question": None if evidence else question})
    missing = [i for i in items if not i["present"]]
    top = scores[kind]
    confidence = "high" if top >= 3 else "medium" if top == 2 else "low"
    high_missing = sum(1 for i in missing if i["severity"] == HIGH)
    alert = "High" if high_missing >= 2 else "Medium" if high_missing == 1 or len(missing) >= 3 else "Low"
    return {"type": kind, "label": spec["label"], "confidence": confidence, "scores": scores,
            "items": items, "missing": [i["id"] for i in missing], "alert": alert, "high_missing": high_missing}
