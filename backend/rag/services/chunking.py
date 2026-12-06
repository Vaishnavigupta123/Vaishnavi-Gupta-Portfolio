"""Text chunking: fixed-size sliding window and recursive splitting.

Pure functions, no Django imports. Every chunk keeps its real character offset
in the source text, so `text[c.start:c.start + c.char_count] == c.content`.
"""
from dataclasses import dataclass

STRATEGIES = ("fixed", "recursive")
SEPARATORS = ("\n\n", "\n", ". ", " ", "")  # biggest natural boundary first


@dataclass
class TextChunk:
    index: int
    content: str
    char_count: int
    token_count: int
    start: int


def estimate_tokens(text: str) -> int:
    """Rough estimate (about 4 characters per token); not a real tokenizer."""
    return max(1, round(len(text) / 4))


def _validate(strategy: str, size: int, overlap: int) -> None:
    if strategy not in STRATEGIES:
        raise ValueError(f"Unknown chunking strategy: {strategy!r}")
    if size < 1:
        raise ValueError("Chunk size must be at least 1.")
    if overlap < 0 or overlap >= size:
        raise ValueError("Overlap must be 0 or more and smaller than the chunk size.")


# ---------------------------------------------------------------- fixed size
def _fixed_spans(text: str, size: int, overlap: int) -> list[tuple[int, int]]:
    step = size - overlap
    spans = []
    for start in range(0, len(text), step):
        end = min(start + size, len(text))
        spans.append((start, end))
        if end == len(text):
            break
    return spans


def fixed_chunks(text: str, size: int, overlap: int) -> list[str]:
    _validate("fixed", size, overlap)
    return [text[a:b] for a, b in _fixed_spans(text, size, overlap)]


# ----------------------------------------------------------------- recursive
def _split_span(text: str, start: int, end: int, budget: int, seps: tuple[str, ...]):
    """Break text[start:end] into contiguous spans, each at most `budget` long,
    cutting at the biggest separator that works."""
    if end - start <= budget:
        return [(start, end)]

    sep = seps[0]
    if sep == "":  # last resort: hard cut
        return [(i, min(i + budget, end)) for i in range(start, end, budget)]

    # split on sep, keeping the separator attached to the piece before it
    parts, pos = [], start
    while pos < end:
        idx = text.find(sep, pos, end)
        cut = end if idx == -1 else idx + len(sep)
        parts.append((pos, cut))
        pos = cut

    pieces = []
    for a, b in parts:
        pieces.extend(_split_span(text, a, b, budget, seps[1:]) if b - a > budget else [(a, b)])

    # greedily merge neighbours back together while they still fit
    merged = [pieces[0]]
    for a, b in pieces[1:]:
        if b - merged[-1][0] <= budget:
            merged[-1] = (merged[-1][0], b)
        else:
            merged.append((a, b))
    return merged


def _recursive_spans(text: str, size: int, overlap: int) -> list[tuple[int, int]]:
    # Leave room for the overlap so that overlap + piece never exceeds `size`.
    budget = size - overlap
    spans = []
    for i, (a, b) in enumerate(_split_span(text, 0, len(text), budget, SEPARATORS)):
        start = max(0, a - overlap) if i > 0 else a
        while start < b and text[start].isspace():
            start += 1
        while b > start and text[b - 1].isspace():
            b -= 1
        if b > start:
            spans.append((start, b))
    return spans


def recursive_chunks(text: str, size: int, overlap: int) -> list[str]:
    _validate("recursive", size, overlap)
    return [text[a:b] for a, b in _recursive_spans(text, size, overlap)]


# ------------------------------------------------------------------ public
def chunk_text(
    text: str, strategy: str = "recursive", size: int = 800, overlap: int = 100
) -> list[TextChunk]:
    _validate(strategy, size, overlap)
    make_spans = _fixed_spans if strategy == "fixed" else _recursive_spans
    return [
        TextChunk(
            index=i,
            content=text[a:b],
            char_count=b - a,
            token_count=estimate_tokens(text[a:b]),
            start=a,
        )
        for i, (a, b) in enumerate(make_spans(text, size, overlap))
    ]
