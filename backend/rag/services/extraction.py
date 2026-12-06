import io
import logging
from dataclasses import dataclass

import docx
import pymupdf

logger = logging.getLogger(__name__)


class ExtractionError(Exception):
    """Raised with a user-safe message when text cannot be extracted."""


@dataclass
class ExtractionResult:
    text: str
    page_count: int | None


def extract_text(file_type: str, data: bytes) -> ExtractionResult:
    extractors = {"txt": _from_txt, "pdf": _from_pdf, "docx": _from_docx}
    try:
        result = extractors[file_type](data)
    except ExtractionError:
        raise
    except Exception:
        logger.exception("extraction failed for %s", file_type)
        raise ExtractionError(f"Could not read this {file_type.upper()} file.") from None

    result.text = result.text.replace("\x00", "").replace("\r\n", "\n").replace("\r", "\n").strip()
    if not result.text:
        raise ExtractionError("No readable text found in this file.")
    return result


def _from_txt(data: bytes) -> ExtractionResult:
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = data.decode("latin-1")
    return ExtractionResult(text, None)


def _from_pdf(data: bytes) -> ExtractionResult:
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        pages = [page.get_text() for page in doc]
        return ExtractionResult("\n\n".join(p.strip() for p in pages if p.strip()), len(pages))


def _from_docx(data: bytes) -> ExtractionResult:
    document = docx.Document(io.BytesIO(data))
    parts = [p.text for p in document.paragraphs]
    for table in document.tables:
        for row in table.rows:
            parts.extend(cell.text for cell in row.cells)
    # keep blank paragraphs as separators, but collapse runs of them
    joined = "\n\n".join(parts)
    while "\n\n\n\n" in joined:
        joined = joined.replace("\n\n\n\n", "\n\n")
    return ExtractionResult(joined, None)
