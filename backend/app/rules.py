"""Deterministic rubric: vague terms, completeness categories, risk scoring, questions."""

# category: (title, (scope impact, unverifiability, pricing dependency), question)
CATEGORIES = {
    "deliverables": ("Deliverables", (3, 2, 3), "What exactly should be delivered?"),
    "scope": ("Pages / screens", (3, 2, 3), "How many pages or screens are needed, and which ones?"),
    "features": ("Features", (3, 2, 3), "What must users be able to do (for example order, book, contact, log in)?"),
    "deadline": ("Deadline", (2, 2, 3), "What is the exact date you need this live?"),
    "budget": ("Budget", (2, 2, 3), "What budget range are you working with?"),
    "content": ("Content & assets", (2, 2, 2), "Who provides the text, images and logo, and by when?"),
    "definition_of_done": ("Definition of done", (2, 3, 2), "How will we both agree the work is finished?"),
    "responsibilities": ("Responsibilities", (2, 2, 1), "Who handles hosting, domain, approvals and maintenance?"),
    "visual_style": ("Visual style", (1, 3, 1), "Can you share two or three examples of a look you like?"),
    "constraints": ("Technical constraints", (2, 2, 1), "Is there any platform, tool or existing system we must work with?"),
}

# term: (category, (scope impact, unverifiability, pricing dependency))
VAGUE_TERMS = {
    # Visual style
    "modern": ("visual_style", (1, 3, 1)),
    "simple": ("visual_style", (1, 3, 1)),
    "clean": ("visual_style", (1, 3, 1)),
    "nice": ("visual_style", (1, 3, 1)),
    "professional": ("visual_style", (1, 3, 1)),
    "sleek": ("visual_style", (1, 3, 1)),
    "minimal": ("visual_style", (1, 3, 1)),
    "minimalist": ("visual_style", (1, 3, 1)),
    "eye-catching": ("visual_style", (1, 3, 1)),
    "attractive": ("visual_style", (1, 3, 1)),
    "user-friendly": ("visual_style", (2, 3, 1)),
    "intuitive": ("visual_style", (2, 3, 1)),
    "aesthetic": ("visual_style", (1, 3, 1)),
    "premium": ("visual_style", (2, 3, 2)),
    "polished": ("visual_style", (1, 3, 1)),
    "fresh": ("visual_style", (1, 3, 1)),
    "good-looking": ("visual_style", (1, 3, 1)),
    # Deadline
    "asap": ("deadline", (2, 3, 3)),
    "quickly": ("deadline", (2, 3, 3)),
    "soon": ("deadline", (2, 3, 3)),
    "urgent": ("deadline", (2, 3, 3)),
    "urgently": ("deadline", (2, 3, 3)),
    "immediately": ("deadline", (2, 3, 3)),
    "right away": ("deadline", (2, 3, 3)),
    "shortly": ("deadline", (2, 3, 3)),
    "this week": ("deadline", (2, 2, 3)),
    "next week": ("deadline", (2, 2, 3)),
    "sometime": ("deadline", (2, 3, 2)),
    "whenever": ("deadline", (2, 3, 2)),
    "tight deadline": ("deadline", (2, 3, 3)),
    "rush": ("deadline", (2, 3, 3)),
    "as soon as possible": ("deadline", (2, 3, 3)),
    "at the earliest": ("deadline", (2, 3, 3)),
    "jaldi": ("deadline", (2, 3, 3)),
    # Scope
    "a few pages": ("scope", (3, 3, 3)),
    "several pages": ("scope", (3, 3, 3)),
    "multiple pages": ("scope", (3, 3, 3)),
    "few screens": ("scope", (3, 3, 3)),
    "several screens": ("scope", (3, 3, 3)),
    "full website": ("scope", (3, 3, 3)),
    "complete website": ("scope", (3, 3, 3)),
    "entire site": ("scope", (3, 3, 3)),
    "end-to-end": ("scope", (3, 3, 3)),
    "etc": ("scope", (3, 3, 3)),
    # Features
    "real-time": ("features", (3, 2, 3)),
    "custom login": ("features", (3, 2, 3)),
    "admin panel": ("features", (3, 2, 3)),
    "dashboard": ("features", (3, 2, 3)),
    "analytics": ("features", (2, 2, 3)),
    "integrations": ("features", (3, 3, 3)),
    "integration": ("features", (3, 3, 3)),
    "automation": ("features", (3, 3, 3)),
    "notifications": ("features", (2, 2, 2)),
    "multi-user": ("features", (3, 2, 3)),
    "roles": ("features", (3, 2, 3)),
    "permissions": ("features", (3, 2, 3)),
    "chatbot": ("features", (3, 2, 3)),
    "ai": ("features", (3, 3, 3)),
    "reporting": ("features", (2, 2, 3)),
    "sync": ("features", (3, 2, 3)),
    # Content & assets
    "later": ("content", (2, 2, 2)),
    "some photos": ("content", (2, 2, 2)),
    "some text": ("content", (2, 2, 2)),
    "some images": ("content", (2, 2, 2)),
    "some content": ("content", (2, 2, 2)),
    "some copy": ("content", (2, 2, 2)),
    "some details": ("content", (2, 2, 2)),
    "when ready": ("content", (2, 3, 2)),
    "baad mein": ("content", (2, 2, 2)),
    "not ready yet": ("content", (2, 3, 2)),
    # Budget
    "cheap": ("budget", (2, 3, 3)),
    "affordable": ("budget", (2, 3, 3)),
    "low budget": ("budget", (2, 3, 3)),
    "budget-friendly": ("budget", (2, 3, 3)),
    "reasonable": ("budget", (2, 3, 3)),
    "flexible": ("budget", (2, 3, 2)),
    "ballpark": ("budget", (2, 3, 3)),
    "rough estimate": ("budget", (2, 3, 3)),
    "tbd": ("budget", (2, 3, 3)),
    "tight budget": ("budget", (2, 3, 3)),
    "budget is tight": ("budget", (2, 3, 3)),
    "low-cost": ("budget", (2, 3, 3)),
    "to be decided": ("budget", (2, 3, 3)),
    # Definition of done
    "bug-free": ("definition_of_done", (2, 3, 2)),
    "production ready": ("definition_of_done", (2, 3, 2)),
    "production-ready": ("definition_of_done", (2, 3, 2)),
    "scalable": ("definition_of_done", (3, 3, 3)),
    "secure": ("definition_of_done", (2, 3, 2)),
    "seo friendly": ("definition_of_done", (2, 3, 2)),
    "seo-friendly": ("definition_of_done", (2, 3, 2)),
    "high performance": ("definition_of_done", (2, 3, 2)),
}

# Tailored clarification questions for high-ambiguity terms so the client brief asks about the exact phrasing.
VAGUE_QUESTIONS = {
    "custom login": "Which sign-in methods (email/password, Google/OAuth, SSO) and user roles are needed?",
    "real-time": "Do updates need live streaming (WebSockets), or is periodic refresh/polling enough?",
    "admin panel": "What specific tasks must admins do (manage users, edit content, approve orders, view reports)?",
    "dashboard": "Which metrics, charts, filters, and export formats belong on the dashboard?",
    "integrations": "Which exact third-party systems or APIs must connect, and who owns their credentials?",
    "integration": "Which exact third-party system or API must connect, and who owns its credentials?",
    "ai": "What exact AI capability is expected (chat, search, classification, generation) and what accuracy is acceptable?",
    "chatbot": "Should the chatbot follow scripted flows or LLM/RAG over your docs, and where should it escalate?",
    "multi-user": "How many user roles exist and what permissions differ between them?",
    "roles": "What distinct user roles exist and what can each role view or edit?",
    "permissions": "What distinct user roles exist and what can each role view or edit?",
    "asap": "What exact target launch date are you aiming for, and is there a fixed event driving it?",
    "quickly": "What exact target launch date are you aiming for, and is there a fixed event driving it?",
    "urgent": "What exact target launch date are you aiming for, and what happens if launch shifts by a week?",
    "urgently": "What exact target launch date are you aiming for, and what happens if launch shifts by a week?",
    "immediately": "What exact target launch date are you aiming for, and what is the minimum needed for day one?",
    "soon": "Which week or month do you need this live?",
    "later": "Who delivers the final text, images, or data, and by what date will it arrive?",
    "some photos": "How many photos exist today, who supplies missing ones, and when will they be delivered?",
    "some text": "Who writes the copy for each page, and when will final approved text be ready?",
    "cheap": "What concrete budget range are you targeting so scope can be matched to it?",
    "affordable": "What concrete budget range are you targeting so scope can be matched to it?",
    "low budget": "What concrete budget ceiling are you working within so features can be prioritized?",
    "scalable": "What expected traffic, concurrent users, or data volume should the system handle at launch and in 12 months?",
    "seo friendly": "Do you need technical SEO basics (meta tags, sitemap, speed) or ongoing keyword/content SEO?",
    "seo-friendly": "Do you need technical SEO basics (meta tags, sitemap, speed) or ongoing keyword/content SEO?",
}

URGENT_DEADLINE_TERMS = {"asap", "quickly", "urgent", "urgently", "immediately", "right away", "this week", "tight deadline", "rush"}
SIMPLE_STYLE_TERMS = {"simple", "minimal", "minimalist", "clean"}
COMPLEX_FEATURE_TERMS = {
    "real-time", "custom login", "admin panel", "dashboard", "integrations",
    "integration", "automation", "multi-user", "roles", "permissions", "ai", "chatbot", "sync",
    "payments", "online orders", "booking", "checkout", "subscriptions",
}

COMPOUND_RISK_RULES = [
    {
        "id": "blind_quote_trap",
        "title": "Blind quote trap",
        "severity": "High",
        "summary": "Client asks for a price while core scope, features, or budget remain unsettled.",
    },
    {
        "id": "schedule_crunch",
        "title": "Schedule vs. scope crunch",
        "severity": "High",
        "summary": "Urgent or vague timeline paired with complex or uncounted deliverables.",
    },
    {
        "id": "expectation_mismatch",
        "title": "Expectation mismatch",
        "severity": "High",
        "summary": "Client calls the work 'simple' or 'minimal' while requesting high-complexity capabilities.",
    },
    {
        "id": "content_dependency_blocker",
        "title": "Content dependency blocker",
        "severity": "Medium",
        "summary": "Missing or delayed client content threatens launch timing and milestone sign-off.",
    },
    {
        "id": "unbounded_scope",
        "title": "Unbounded scope",
        "severity": "High",
        "summary": "Both page/screen count and feature list are unsettled, creating high effort variance.",
    },
    {
        "id": "missing_acceptance_criteria",
        "title": "Missing acceptance & ownership",
        "severity": "Medium",
        "summary": "No definition of done or hosting/maintenance ownership increases post-launch revision risk.",
    },
    {
        "id": "low_budget_high_scope",
        "title": "Budget vs. complexity tension",
        "severity": "High",
        "summary": "Low/vague budget signals conflict with multi-feature or urgent requirements.",
    },
    {
        "id": "uncaptured_scope",
        "title": "Uncaptured request details",
        "severity": "Medium",
        "summary": "Non-trivial sentences in the request were not mapped to any brief category.",
    },
]


def risk(scores: tuple[int, int, int]) -> str:
    total = sum(scores)
    return "High" if total >= 7 else "Medium" if total >= 5 else "Low"

