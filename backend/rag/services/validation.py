import io
import zipfile

from django.conf import settings

ALLOWED_TYPES = {".pdf": "pdf", ".txt": "txt", ".docx": "docx"}
MAX_DOCX_UNCOMPRESSED = 50 * 1024 * 1024  # decompression-bomb guard


class UploadRejected(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


def _extension(filename: str) -> str:
    dot = filename.rfind(".")
    return filename[dot:].lower() if dot != -1 else ""


def validate_upload(filename: str, data: bytes) -> str:
    """Check size, extension AND file content. Returns 'pdf' | 'txt' | 'docx'."""
    if len(data) == 0:
        raise UploadRejected("empty", "The file is empty.")
    if len(data) > settings.MAX_UPLOAD_BYTES:
        mb = settings.MAX_UPLOAD_BYTES // (1024 * 1024)
        raise UploadRejected("too_large", f"File is larger than {mb} MB.")

    file_type = ALLOWED_TYPES.get(_extension(filename))
    if file_type is None:
        raise UploadRejected("unsupported_type", "Only PDF, TXT and DOCX files are supported.")

    if file_type == "pdf":
        if not data.startswith(b"%PDF-"):
            raise UploadRejected("corrupt", "This does not look like a valid PDF.")
    elif file_type == "docx":
        _check_docx(data)
    else:
        _check_txt(data)
    return file_type


def _check_docx(data: bytes) -> None:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            info = z.getinfo("word/document.xml")
            if sum(i.file_size for i in z.infolist()) > MAX_DOCX_UNCOMPRESSED or (
                info.file_size > MAX_DOCX_UNCOMPRESSED
            ):
                raise UploadRejected("corrupt", "The DOCX file is too large when unpacked.")
    except (zipfile.BadZipFile, KeyError):
        raise UploadRejected("corrupt", "This does not look like a valid DOCX.") from None


def _check_txt(data: bytes) -> None:
    if b"\x00" in data:
        raise UploadRejected("corrupt", "This does not look like a text file.")
