import pytest

from rag.services.extraction import ExtractionError, extract_text
from tests.fixtures import make_docx, make_pdf, make_txt


def test_txt_roundtrip_with_unicode_and_emoji():
    text = "Héllo wörld 🚀\nसाइंस और AI"
    res = extract_text("txt", make_txt(text))
    assert res.text == text
    assert res.page_count is None


def test_txt_crlf_normalized():
    assert extract_text("txt", b"a\r\nb").text == "a\nb"


def test_txt_latin1_fallback():
    assert extract_text("txt", "café".encode("latin-1")).text == "café"


def test_pdf_two_pages():
    res = extract_text("pdf", make_pdf("First page about cats.", "Second page about dogs."))
    assert res.page_count == 2
    assert "cats" in res.text and "dogs" in res.text
    assert res.text.index("cats") < res.text.index("dogs")


def test_docx_paragraphs_joined_with_blank_lines():
    res = extract_text("docx", make_docx(["Alpha", "", "Beta"]))
    assert res.text == "Alpha\n\nBeta"
    assert res.page_count is None


def test_whitespace_only_txt_rejected():
    with pytest.raises(ExtractionError):
        extract_text("txt", b"  \n\t \n")


def test_blank_pdf_without_text_layer_rejected():
    with pytest.raises(ExtractionError):
        extract_text("pdf", make_pdf(""))


def test_truncated_pdf_gives_extraction_error_not_library_error():
    with pytest.raises(ExtractionError):
        extract_text("pdf", make_pdf("hello world")[:60])


def test_empty_docx_rejected():
    with pytest.raises(ExtractionError):
        extract_text("docx", make_docx([]))


def test_nul_characters_are_removed_from_extracted_text():
    assert extract_text("txt", b"a\x00b").text == "ab"
