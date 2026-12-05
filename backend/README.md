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
