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


def find_span(source: str, quote: str) -> tuple[int, int] | None:
    """Locate quote in source on word boundaries. Returns original (start, end) or None."""
    norm, index = normalize(source)
    needle = normalize(quote)[0].strip()
    if not needle or not any(c.isalnum() for c in needle):
        return None
    pattern = re.escape(needle)
    if needle[0].isalnum():
        pattern = r"(?<![^\W_])" + pattern
    if needle[-1].isalnum():
        pattern += r"(?![^\W_])"
    match = re.search(pattern, norm)
    if not match:
        return None
    return index[match.start()], index[match.end() - 1] + 1
