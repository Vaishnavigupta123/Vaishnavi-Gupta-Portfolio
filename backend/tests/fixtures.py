"""Builders for real in-memory documents used by the tests."""
import io
import zipfile

import docx
import pymupdf


def make_txt(text: str) -> bytes:
    return text.encode("utf-8")


def make_pdf(*pages: str) -> bytes:
    """One PDF page per string. Empty string gives a blank page (no text layer)."""
    doc = pymupdf.open()
    for text in pages or ("",):
        page = doc.new_page()
        if text:
            page.insert_textbox(pymupdf.Rect(50, 50, 550, 780), text, fontsize=11)
    data = doc.tobytes()
    doc.close()
    return data


def make_docx(paragraphs: list[str]) -> bytes:
    d = docx.Document()
    for p in paragraphs:
        d.add_paragraph(p)
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


def make_zip_without_word_document() -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("hello.txt", "hi")
    return buf.getvalue()


def make_zip_bomb_docx(uncompressed_mb: int = 60) -> bytes:
    """A zip with word/document.xml that is tiny compressed but huge uncompressed."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("word/document.xml", b"0" * (uncompressed_mb * 1024 * 1024))
    return buf.getvalue()
