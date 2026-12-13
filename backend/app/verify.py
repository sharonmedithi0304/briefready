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


_UNIT_GAP = re.compile(r"(\d)\s+(thousands?|hundreds?|lakhs?|crores?|millions?|pages?|screens?|k|m)\b", re.I)
_UNIT_MERGED = re.compile(r"(\d)(thousands?|hundreds?|lakhs?|crores?|millions?|pages?|screens?|k|m)\b", re.I)


def find_all_spans(source: str, quote: str) -> list[tuple[int, int]]:
    """Locate every occurrence of quote in source on word boundaries."""
    pattern = _pattern_for(quote)
    if pattern is None:
        return []
    norm, index = normalize(source)
    hits = [(index[m.start()], index[m.end() - 1] + 1) for m in re.finditer(pattern, norm)]
    if not hits:
        for alt_quote in (_UNIT_GAP.sub(r"\1\2", quote), _UNIT_MERGED.sub(r"\1 \2", quote)):
            if alt_quote != quote:
                alt = _pattern_for(alt_quote)
                if alt:
                    hits = [(index[m.start()], index[m.end() - 1] + 1) for m in re.finditer(alt, norm)]
                    if hits:
                        break
    return hits


def find_span(source: str, quote: str) -> tuple[int, int] | None:
    """Locate first occurrence of quote in source on word boundaries. Returns original (start, end) or None."""
    hits = find_all_spans(source, quote)
    return hits[0] if hits else None
