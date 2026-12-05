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
    "modern": ("visual_style", (1, 3, 1)),
    "simple": ("visual_style", (1, 3, 1)),
    "clean": ("visual_style", (1, 3, 1)),
    "nice": ("visual_style", (1, 3, 1)),
    "professional": ("visual_style", (1, 3, 1)),
    "asap": ("deadline", (2, 3, 3)),
    "quickly": ("deadline", (2, 3, 3)),
    "soon": ("deadline", (2, 3, 3)),
    "urgent": ("deadline", (2, 3, 3)),
    "real-time": ("features", (3, 2, 3)),
    "custom login": ("features", (3, 2, 3)),
    "admin panel": ("features", (3, 2, 3)),
    "dashboard": ("features", (3, 2, 3)),
    "later": ("content", (2, 2, 2)),
    "some": ("content", (2, 2, 2)),
}


def risk(scores: tuple[int, int, int]) -> str:
    total = sum(scores)
    return "High" if total >= 7 else "Medium" if total >= 5 else "Low"
