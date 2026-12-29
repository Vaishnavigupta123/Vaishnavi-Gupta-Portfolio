# RAG Playground backend

Django + DRF + Postgres/pgvector. Isolated from any other Docker containers on your machine.

## Prerequisites
- Docker Desktop running
- Python 3.12 or 3.13

## Setup (from the repo root)
```powershell
docker compose up -d                     # starts rag-db (pgvector) on host port 5433
py -3.13 -m venv backend/.venv
backend/.venv/Scripts/pip install -r backend/requirements.txt
copy backend\.env.example backend\.env   # then edit SECRET_KEY if you like
cd backend
.venv/Scripts/python manage.py migrate
.venv/Scripts/python manage.py runserver
```
Open http://localhost:8000/api/rag/health/ — expect `{"status":"ok","db":true,"pgvector":true}`.

## Tests
```powershell
cd backend
.venv/Scripts/python -m pytest
```
Tests use the same Docker database (Django creates a separate `test_rag` DB).

## Environment variables
See `.env.example`. `SECRET_KEY` is required unless `DEBUG=true`.

## Notes
- Postgres is on **5433** so it cannot clash with another Postgres on 5432.
- Embedding vectors are 384-dimensional (fastembed default). The size is frozen in
  `rag/models.py` and the migration. Changing it needs a new migration and re-embedding;
  each chunk stores `embedding_model` and `embedding_dimension` for that reason.

## Ask API (Plan 4)
`POST /api/rag/ask/` with `X-Session-Id` and JSON `{"query": "...", "top_k": 5, "threshold": 0.35, "document_id": "..."}` (only `query` is required).

The reply is a stream of server-sent events: `sources`, then `token` pieces, then `done`. A failure after the stream has started arrives as an `error` event with `code` `llm_not_configured`, `llm_busy` or `llm_unavailable`.

Chunks less similar than `ANSWER_MIN_SIMILARITY` (default 0.35) are left out. If none remain, the model is not called. Answering needs `GEMINI_API_KEY` in `.env`; the question and the matching chunks are sent to Google.

## Documents API (Plan 2)
All endpoints need an `X-Session-Id` header (16-64 chars: letters, digits, `-`, `_`). A session only sees its own documents.

| Method | URL | What it does |
|---|---|---|
| POST | `/api/rag/documents/upload/` | Multipart: `file` (pdf/txt/docx, max 5 MB), optional `strategy` (`fixed`/`recursive`), `chunk_size` (100-4000), `chunk_overlap` |
| GET | `/api/rag/documents/` | Paginated list with status and pipeline stages |
| DELETE | `/api/rag/documents/{id}/` | Delete a document and its chunks |
| GET | `/api/rag/documents/{id}/chunks/` | Paginated chunks (50 per page) |

Errors are `{"code": "...", "detail": "..."}`: `unsupported_type`, `corrupt`, `empty`, `too_large`, `invalid_config`, `no_file`, `duplicate` (409), `document_limit` (409).

Limits and mode (env): `MAX_UPLOAD_BYTES`, `MAX_DOCS_PER_SESSION`, `INGESTION_BACKEND` (`thread` default, `inline` runs synchronously).
