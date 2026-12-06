"""Fail-closed quote verification: a quote counts only if it exists in the request."""
import re
import unicodedata

_CHARS = {"‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-"}


def normalize(text: str) -> tuple[str, list[int]]:
    """Return normalized text plus, for each normalized char, its index in the original."""
    out: list[str] = []
    index: list[int] = []
    for i, raw in enumerate(text):
        for ch in unicodedata.normalize("NFKC", _CHARS.get(raw, raw)):
            if ch.isspace():
                if not out or out[-1] == " ":
                    continue
                ch = " "
            for low in ch.lower():
                out.append(low)
                index.append(i)
    return "".join(out), index


def _pattern_for(quote: str) -> str | None:
    """Build a word-boundary regex over normalized text for quote, or None if empty."""
    needle = normalize(quote)[0].strip()
    if not needle or not any(c.isalnum() for c in needle):
        return None
    pattern = re.escape(needle)
    if needle[0].isalnum():
        pattern = r"(?<![^\W_])" + pattern
    if needle[-1].isalnum():
        pattern += r"(?![^\W_])"
    return pattern


def find_all_spans(source: str, quote: str) -> list[tuple[int, int]]:
    """Locate every occurrence of quote in source on word boundaries."""
    pattern = _pattern_for(quote)
    if pattern is None:
        return []
    norm, index = normalize(source)
    return [(index[m.start()], index[m.end() - 1] + 1) for m in re.finditer(pattern, norm)]


def find_span(source: str, quote: str) -> tuple[int, int] | None:
    """Locate first occurrence of quote in source on word boundaries. Returns original (start, end) or None."""
    pattern = _pattern_for(quote)
    if pattern is None:
        return None
    norm, index = normalize(source)
    match = re.search(pattern, norm)
    if not match:
        return None
    return index[match.start()], index[match.end() - 1] + 1
