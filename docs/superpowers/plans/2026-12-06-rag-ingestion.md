# RAG Ingestion Implementation Plan (Plan 2 of 7)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (chosen by the owner: native). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Real document ingestion: upload PDF/TXT/DOCX, validate, extract text, chunk it (fixed-size and recursive), and expose list/delete/chunks APIs, with every stage recorded in `PipelineStage`.

**Architecture:** Thin DRF views over small service modules in `rag/services/` (validation, extraction, chunking, ingestion). Upload returns immediately; `ingestion.dispatch()` runs the pipeline in a background thread (`inline` in tests). Original bytes are processed in memory and never stored. Everything is scoped by an anonymous `X-Session-Id` header.

**Tech Stack:** Django/DRF (existing), PyMuPDF, python-docx, pytest.

**Spec:** `docs/superpowers/specs/2026-12-05-rag-playground-design.md` · Builds on Plan 1 (`docs/superpowers/plans/2026-12-05-rag-backend-foundation.md`).

## Global Constraints

- Supported types: PDF, TXT, DOCX only. Max upload **5 MB**; max **5 documents per session**. Defaults chunk size **800**, overlap **100**; allowed size 100–4000, overlap 0 ≤ overlap < size.
- Strategies: `fixed` and `recursive`.
- No fake data: stage status, counts and durations come from real execution.
- Never return exception text or stack traces; log server-side.
- A session only ever sees its own documents; other sessions get 404.
- Original files are not stored; `expires_at` = created + 24h (cleanup job is Plan 5).
- Do not touch `frontend/`.

## Review Focus

- Empty file, whitespace-only file, and a file whose text extracts to nothing → document `failed` with a readable message. (Task 4/5)
- A binary/renamed file (`.pdf` that is not a PDF, `.docx` that is not a zip) → 400, never a crash. (Task 1)
- Corrupted PDF/DOCX → `failed` status, not a 500. (Task 2/4)
- Overlap ≥ size or size out of range → 400 / `ValueError`, never an infinite loop. (Task 3/5)
- Text shorter than one chunk → exactly one chunk; text with no separators (one giant word) still splits. (Task 3)
- Unicode/emoji text keeps characters intact (no mid-character cuts). (Task 3)
- Missing/invalid `X-Session-Id` → 400; other session's document → 404 on delete and chunks. (Task 1/5)
- Same file twice → 409; re-uploading after a `failed` attempt works. (Task 5)
- Sixth document in a session → 429-style rejection (use 409/422 with clear code `document_limit`). (Task 5)

---

## File Structure

```
backend/rag/session.py                # session_id extraction/validation
backend/rag/serializers.py            # Document, Chunk, PipelineStage serializers
backend/rag/services/__init__.py
backend/rag/services/validation.py    # file type/size/magic-byte checks
backend/rag/services/extraction.py    # pdf/docx/txt -> text
backend/rag/services/chunking.py      # fixed + recursive splitters
backend/rag/services/ingestion.py    # pipeline + background dispatch
backend/rag/views.py                  # + upload/list/delete/chunks views
backend/rag/urls.py                   # + routes
backend/tests/{test_session,test_validation,test_extraction,test_chunking,test_ingestion,test_documents_api}.py
backend/tests/fixtures.py             # builders for in-memory pdf/docx/txt bytes
```

---

### Task 1: Dependencies, session id, upload validation

**Files:** Create `rag/session.py`, `rag/services/{__init__,validation}.py`, `tests/{test_session,test_validation,fixtures}.py`; Modify `requirements.txt`, `config/settings.py`, `.env.example`.

**Interfaces:**
- Produces settings: `MAX_UPLOAD_BYTES=5*1024*1024`, `MAX_DOCS_PER_SESSION=5`, `DEFAULT_CHUNK_SIZE=800`, `DEFAULT_CHUNK_OVERLAP=100`, `MIN_CHUNK_SIZE=100`, `MAX_CHUNK_SIZE=4000`, `INGESTION_BACKEND` (`thread`|`inline`, default `thread`); `pytest.ini` env sets `INGESTION_BACKEND=inline`.
- `session.get_session_id(request) -> str`: reads `X-Session-Id`, must match `^[A-Za-z0-9_-]{16,64}$`, else raises `rest_framework.exceptions.ValidationError({"session": ...})` (400).
- `validation.validate_upload(filename: str, data: bytes) -> str` returns file type `"pdf"|"txt"|"docx"`; raises `UploadRejected(code: str, message: str)` with codes `empty`, `too_large`, `unsupported_type`, `corrupt`.
- `fixtures.py`: `make_pdf(text: str) -> bytes` (via PyMuPDF), `make_docx(paragraphs: list[str]) -> bytes` (python-docx), `make_txt(text: str) -> bytes`.

- [ ] **Step 1:** Add `PyMuPDF` and `python-docx` to `requirements.txt`, install into the venv, confirm `import fitz, docx` works on Python 3.13.
- [ ] **Step 2: Write failing tests.** `test_session.py`: valid id accepted; missing header, too short, and illegal characters (`"../x"`) each raise 400. `test_validation.py`: txt ok; pdf ok (`make_pdf`); docx ok (`make_docx`); empty bytes → `empty`; 5 MB+1 → `too_large`; `.exe` → `unsupported_type`; bytes `b"hello"` named `a.pdf` → `corrupt`; random bytes named `a.docx` → `corrupt`; a zip without `word/document.xml` named `a.docx` → `corrupt`; txt containing NUL bytes → `corrupt`; docx whose declared uncompressed size > 50 MB → `corrupt` (decompression-bomb guard, build with a highly compressible zip).
- [ ] **Step 3: Run, verify FAIL** (`python -m pytest tests/test_session.py tests/test_validation.py -q`).
- [ ] **Step 4: Implement** per Interfaces. Type is decided by extension whitelist AND content signature (`%PDF-` prefix; zip magic + `word/document.xml` present for docx; utf-8-decodable without NUL for txt). Size check is first.
- [ ] **Step 5: Verify PASS**, run full suite, commit `feat(backend): session id and upload validation`.

---

### Task 2: Text extraction

**Files:** Create `rag/services/extraction.py`, `tests/test_extraction.py`.

**Interfaces:**
- Consumes: `fixtures.make_*`, `validation` file types.
- Produces: `@dataclass ExtractionResult(text: str, page_count: int | None)`; `extract_text(file_type: str, data: bytes) -> ExtractionResult`; raises `ExtractionError(message: str)` for unreadable/empty content.

- [ ] **Step 1: Failing tests:** txt round-trips (including emoji and non-ASCII); pdf with two pages gives `page_count == 2` and contains both pages' text; docx paragraphs joined by blank lines; whitespace-only txt → `ExtractionError`; PDF with no text layer (blank page) → `ExtractionError`; truncated PDF bytes → `ExtractionError` (not a raw library exception).
- [ ] **Step 2: Run, verify FAIL.**
- [ ] **Step 3: Implement.** TXT: decode `utf-8-sig`, fall back to `latin-1`. PDF: PyMuPDF `page.get_text()` per page, joined by `\n\n`. DOCX: python-docx paragraphs plus table cell text, non-empty, joined by `\n\n`. Normalize `\r\n`→`\n`; result must contain non-whitespace text.
- [ ] **Step 4: Verify PASS**, full suite, commit `feat(backend): text extraction for pdf/docx/txt`.

---

### Task 3: Chunking

**Files:** Create `rag/services/chunking.py`, `tests/test_chunking.py`.

**Interfaces:**
- Produces: `@dataclass TextChunk(index: int, content: str, char_count: int, token_count: int, start: int)` (`start` = character offset in the source text); `chunk_text(text: str, strategy: str = "recursive", size: int = 800, overlap: int = 100) -> list[TextChunk]`; `fixed_chunks(text, size, overlap) -> list[str]`; `recursive_chunks(text, size, overlap) -> list[str]`; `estimate_tokens(text: str) -> int` (documented estimate: `max(1, round(len(text)/4))`). Invalid params (`size < 1`, `overlap < 0`, `overlap >= size`, unknown strategy) raise `ValueError`.
- Note: chunk start offsets are real positions in the source (`text[start:start+char_count] == content`) so the UI can highlight them.

- [ ] **Step 1: Failing tests:**
  - fixed: 2000-char text, size 800, overlap 100 → chunk starts `0, 700, 1400` and every chunk ≤ 800; consecutive chunks share exactly the 100-char overlap; joining non-overlapping parts reconstructs the text.
  - text shorter than size → one chunk equal to the text.
  - recursive: paragraphs separated by `\n\n` are split at paragraph boundaries when they fit; a chunk never exceeds `size`; a single 5000-char word with no separators still splits into ≤ size pieces.
  - recursive overlap: each chunk after the first begins with up to `overlap` trailing characters of the previous chunk.
  - every chunk satisfies `text[c.start:c.start+c.char_count] == c.content`.
  - emoji/unicode text of 3000 chars splits without breaking characters (all chunks round-trip `encode/decode`).
  - `ValueError` for `overlap >= size`, `size=0`, unknown strategy; function terminates (no infinite loop) on `size=1, overlap=0`.
  - `indexes` are `0..n-1`; empty text → `[]`.
- [ ] **Step 2: Run, verify FAIL.**
- [ ] **Step 3: Implement.** Fixed: sliding window with step `size - overlap`. Recursive: split on separators in order `["\n\n", "\n", ". ", " ", ""]`, greedily pack pieces up to `size`, recurse with the next separator for oversized pieces, then apply overlap by prefixing the tail of the previous chunk; compute `start` by locating each chunk in the source from a moving cursor. Pure functions, no Django imports.
- [ ] **Step 4: Verify PASS**, full suite, commit `feat(backend): fixed and recursive chunking`.

---

### Task 4: Ingestion pipeline

**Files:** Create `rag/services/ingestion.py`, `tests/test_ingestion.py`.

**Interfaces:**
- Consumes: `validate_upload` file types, `extract_text`, `chunk_text`, models `Document`, `Chunk`, `PipelineStage` (stage names `ingestion`, `extraction`, `chunking`).
- Produces: `@dataclass IngestionConfig(strategy: str, size: int, overlap: int)`; `create_document(session_id, filename, file_type, data, config) -> Document` (computes sha256 `content_hash`, sets `size_bytes`, `expires_at`, creates the three `PipelineStage` rows pending, marks `ingestion` completed with details `{size_bytes, file_type}`); `run_ingestion(document_id: UUID, data: bytes, config: IngestionConfig) -> None`; `dispatch(document_id, data, config) -> threading.Thread | None` (runs `run_ingestion` inline when `settings.INGESTION_BACKEND == "inline"`, else in a daemon thread that calls `django.db.close_old_connections()` in `finally`).
- Behaviour of `run_ingestion`: document → `processing`; extraction stage records `duration_ms`, `details={chars, pages}`; chunking stage records `details={strategy,size,overlap,chunks,avg_chunk_chars}`; saves `Document.char_count`, `page_count`, bulk-creates `Chunk` rows; document → `completed`. On any failure: the failing stage and the document become `failed`, `error_message` is a short user-safe message, the exception is logged, and no partial chunks remain.

- [ ] **Step 1: Failing tests** (`django_db`; use `fixtures`): happy path for txt, pdf and docx (document `completed`, chunk count equals `ceil` expectation, stages all `completed` with `duration_ms` not None, chunking details match config); empty-text pdf → document `failed`, extraction stage `failed`, zero chunks, `error_message` readable and free of `Traceback`; corrupted pdf bytes → `failed`; recursive vs fixed strategies produce different chunk counts on a paragraph text; a failure inside chunking (monkeypatch `chunk_text` to raise) leaves zero chunks and a `failed` chunking stage; one `django_db(transaction=True)` test with `INGESTION_BACKEND="thread"` joins the returned thread and sees `completed`.
- [ ] **Step 2: Run, verify FAIL.**
- [ ] **Step 3: Implement** per Interfaces, wrapping chunk creation in `transaction.atomic()`; timing with `time.perf_counter()`.
- [ ] **Step 4: Verify PASS**, full suite, commit `feat(backend): ingestion pipeline with recorded stages`.

---

### Task 5: Documents API

**Files:** Create `rag/serializers.py`, `tests/test_documents_api.py`; Modify `rag/views.py`, `rag/urls.py`, `config/settings.py` (DRF `PAGE_SIZE=20`, parsers JSON+Multipart), `backend/README.md`.

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces endpoints (all require `X-Session-Id`):
  - `POST /api/rag/documents/upload/` multipart: `file`, optional `strategy`, `chunk_size`, `chunk_overlap`. 201 with the document JSON (`id, filename, file_type, size_bytes, page_count, char_count, status, error_message, created_at, stages[], chunk_count`). 400 `{"code": "...", "detail": "..."}` for `UploadRejected`/bad params; 409 `{"code":"duplicate","document_id":...}` for the same hash in the session (a `failed` existing row is deleted and the upload proceeds); 409 `{"code":"document_limit"}` at 5 documents.
  - `GET /api/rag/documents/` → paginated (`count, next, previous, results`), newest first, only this session.
  - `DELETE /api/rag/documents/{id}/` → 204; 404 for other sessions' ids.
  - `GET /api/rag/documents/{id}/chunks/` → paginated (`page_size=50`), fields `id, index, content, char_count, token_count`; 404 for other sessions.

- [ ] **Step 1: Failing tests** (APIClient, `X-Session-Id` header): upload txt → 201, then GET list shows it `completed` with `chunk_count > 0` and three stages; chunk list ordered by index; upload with `chunk_size=200&chunk_overlap=20&strategy=fixed` yields chunk count matching the chunker; invalid `chunk_overlap>=chunk_size` → 400; unsupported `.exe`, renamed binary `.pdf`, empty file, oversize → 400 with the right `code`; duplicate → 409 and still one document; failed doc (empty-text PDF) can be re-uploaded after fixing nothing → second attempt replaces the failed row (still one document); 6th distinct document → 409 `document_limit`; session B gets 404 on delete and chunks of session A's doc and an empty list; missing header → 400; delete removes chunks and stages; no response body contains `Traceback`.
- [ ] **Step 2: Run, verify FAIL.**
- [ ] **Step 3: Implement** views (APIView/generic with `MultiPartParser`), serializers, routes. Reject before reading the whole body when `Content-Length > MAX_UPLOAD_BYTES + 1 MiB`; also set `DATA_UPLOAD_MAX_MEMORY_SIZE`/`FILE_UPLOAD_MAX_MEMORY_SIZE` to 6 MiB.
- [ ] **Step 4: Verify PASS**, full suite green.
- [ ] **Step 5: Manual end-to-end:** start the server and upload a real PDF with `curl -F file=@...` using a made-up session id; show the JSON; confirm rows in `rag_document`/`rag_chunk`.
- [ ] **Step 6:** Document the endpoints and env vars in `backend/README.md`; commit `feat(backend): documents upload/list/delete/chunks API`.

---

## Self-Review

- **Spec coverage:** upload validation, real extraction, configurable chunking (fixed + recursive), background processing, per-stage timings, list/delete/chunks, session scoping, and the failed-upload fix from the Plan 1 review are all covered.
- **Interfaces:** `IngestionConfig`, `ExtractionResult`, `TextChunk`, `UploadRejected` are each defined once and used consistently.
- **Review Focus:** every line maps to a named test above.
- **Out of scope here:** embeddings/vector search (Plan 3), rate limiting and expiry cleanup (Plan 5), frontend (Plan 6).
