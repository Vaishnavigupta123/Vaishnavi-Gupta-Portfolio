import pytest

from rag.services.validation import UploadRejected, validate_upload
from tests.fixtures import (
    make_docx,
    make_pdf,
    make_txt,
    make_zip_bomb_docx,
    make_zip_without_word_document,
)

MB = 1024 * 1024


def code_of(filename, data):
    with pytest.raises(UploadRejected) as exc:
        validate_upload(filename, data)
    return exc.value.code


def test_txt_ok():
    assert validate_upload("a.txt", make_txt("hello")) == "txt"


def test_pdf_ok():
    assert validate_upload("a.PDF", make_pdf("hello")) == "pdf"


def test_docx_ok():
    assert validate_upload("a.docx", make_docx(["hello"])) == "docx"


def test_empty_rejected():
    assert code_of("a.txt", b"") == "empty"


def test_too_large_rejected():
    assert code_of("a.txt", b"a" * (5 * MB + 1)) == "too_large"


def test_exactly_max_size_allowed():
    assert validate_upload("a.txt", b"a" * (5 * MB)) == "txt"


def test_unsupported_extension_rejected():
    assert code_of("virus.exe", b"MZ....") == "unsupported_type"


def test_no_extension_rejected():
    assert code_of("README", b"hello") == "unsupported_type"


def test_text_renamed_to_pdf_rejected():
    assert code_of("a.pdf", b"hello") == "corrupt"


def test_random_bytes_named_docx_rejected():
    assert code_of("a.docx", b"not a zip at all") == "corrupt"


def test_zip_without_word_document_rejected():
    assert code_of("a.docx", make_zip_without_word_document()) == "corrupt"


def test_txt_with_nul_bytes_rejected():
    assert code_of("a.txt", b"abc\x00def") == "corrupt"


def test_docx_decompression_bomb_rejected():
    assert code_of("a.docx", make_zip_bomb_docx(60)) == "corrupt"
