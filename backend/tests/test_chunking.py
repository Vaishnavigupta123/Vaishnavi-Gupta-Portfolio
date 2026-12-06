import pytest

from rag.services.chunking import (
    chunk_text,
    estimate_tokens,
    fixed_chunks,
    recursive_chunks,
)


def test_fixed_chunk_positions_and_overlap():
    text = "".join(chr(97 + i % 26) for i in range(2000))
    chunks = chunk_text(text, "fixed", size=800, overlap=100)
    assert [c.start for c in chunks] == [0, 700, 1400]
    assert all(c.char_count <= 800 for c in chunks)
    assert chunks[0].content[-100:] == chunks[1].content[:100]
    assert chunks[1].content[-100:] == chunks[2].content[:100]


def test_fixed_chunks_cover_whole_text():
    text = "x" * 2000
    chunks = chunk_text(text, "fixed", size=800, overlap=100)
    assert chunks[-1].start + chunks[-1].char_count == 2000


def test_text_shorter_than_size_gives_one_chunk():
    chunks = chunk_text("short text", "fixed", size=800, overlap=100)
    assert len(chunks) == 1 and chunks[0].content == "short text"
    chunks = chunk_text("short text", "recursive", size=800, overlap=100)
    assert len(chunks) == 1 and chunks[0].content == "short text"


def test_empty_text_gives_no_chunks():
    assert chunk_text("", "recursive") == []
    assert chunk_text("", "fixed") == []


def test_recursive_splits_on_paragraph_boundaries():
    paras = ["Paragraph %d. " % i + "word " * 30 for i in range(6)]
    text = "\n\n".join(p.strip() for p in paras)
    chunks = chunk_text(text, "recursive", size=400, overlap=0)
    assert all(c.char_count <= 400 for c in chunks)
    # with no overlap each chunk starts exactly at a paragraph start
    for c in chunks:
        assert c.content.startswith("Paragraph")


def test_recursive_never_exceeds_size_even_with_one_giant_word():
    chunks = chunk_text("a" * 5000, "recursive", size=800, overlap=100)
    assert len(chunks) > 1
    assert all(c.char_count <= 800 for c in chunks)


def test_recursive_overlap_carries_tail_of_previous_chunk():
    text = " ".join(f"word{i}" for i in range(400))
    chunks = chunk_text(text, "recursive", size=300, overlap=50)
    assert len(chunks) > 2
    for prev, cur in zip(chunks, chunks[1:]):
        shared = prev.content[-20:]
        assert shared in cur.content[:80]


@pytest.mark.parametrize("strategy", ["fixed", "recursive"])
def test_every_chunk_maps_back_to_source_offsets(strategy):
    text = ("Alpha beta gamma.\n\n" * 60) + "tail " * 100
    for c in chunk_text(text, strategy, size=300, overlap=40):
        assert text[c.start : c.start + c.char_count] == c.content


@pytest.mark.parametrize("strategy", ["fixed", "recursive"])
def test_unicode_and_emoji_are_not_cut_mid_character(strategy):
    text = "नमस्ते दुनिया 🚀🔥 " * 300
    chunks = chunk_text(text, strategy, size=250, overlap=30)
    for c in chunks:
        assert c.content.encode("utf-8").decode("utf-8") == c.content
        assert text[c.start : c.start + c.char_count] == c.content


def test_indexes_are_sequential():
    chunks = chunk_text("word " * 1000, "recursive", size=300, overlap=30)
    assert [c.index for c in chunks] == list(range(len(chunks)))


def test_token_estimate():
    assert estimate_tokens("a" * 400) == 100
    assert estimate_tokens("a") == 1
    chunks = chunk_text("a" * 400, "fixed", size=400, overlap=0)
    assert chunks[0].token_count == 100


@pytest.mark.parametrize(
    "kwargs",
    [
        {"size": 100, "overlap": 100},
        {"size": 100, "overlap": 150},
        {"size": 0, "overlap": 0},
        {"size": 100, "overlap": -1},
        {"size": 100, "overlap": 10, "strategy": "magic"},
    ],
)
def test_invalid_parameters_raise_value_error(kwargs):
    kwargs.setdefault("strategy", "fixed")
    with pytest.raises(ValueError):
        chunk_text("some text", **kwargs)


def test_tiny_chunk_size_terminates():
    chunks = chunk_text("abcdef", "fixed", size=1, overlap=0)
    assert [c.content for c in chunks] == list("abcdef")
    chunks = chunk_text("abcdef", "recursive", size=1, overlap=0)
    assert "".join(c.content for c in chunks) == "abcdef"


def test_fixed_and_recursive_differ_on_paragraph_text():
    text = "\n\n".join(("Sentence number %d is here. " % i) * 5 for i in range(20))
    a = chunk_text(text, "fixed", size=300, overlap=0)
    b = chunk_text(text, "recursive", size=300, overlap=0)
    assert [c.content for c in a] != [c.content for c in b]


def test_plain_helpers_return_strings():
    assert fixed_chunks("abcdef", 3, 0) == ["abc", "def"]
    assert isinstance(recursive_chunks("abc def", 100, 0)[0], str)


def test_overlap_above_half_of_size_is_rejected():
    with pytest.raises(ValueError):
        chunk_text("x" * 1000, "fixed", size=100, overlap=51)
    with pytest.raises(ValueError):
        chunk_text("x" * 1000, "recursive", size=100, overlap=51)
    assert chunk_text("x" * 1000, "fixed", size=100, overlap=50)


def test_worst_allowed_overlap_keeps_total_output_bounded():
    text = "x" * 20000
    for strategy in ("fixed", "recursive"):
        chunks = chunk_text(text, strategy, size=4000, overlap=2000)
        assert sum(c.char_count for c in chunks) <= 2.2 * len(text)


def test_recursive_never_emits_a_chunk_that_only_repeats_the_previous_one():
    text = "x" * 700 + "\n\n" + "y" * 700
    chunks = chunk_text(text, "recursive", size=800, overlap=100)
    for prev, cur in zip(chunks, chunks[1:]):
        assert cur.content not in prev.content
        assert cur.start > prev.start
        assert cur.start + cur.char_count > prev.start + prev.char_count
