import logging

from django.db import connection
from rest_framework.response import Response
from rest_framework.views import APIView

logger = logging.getLogger(__name__)


def pgvector_installed() -> bool:
    with connection.cursor() as cur:
        cur.execute("SELECT 1 FROM pg_extension WHERE extname = 'vector'")
        return cur.fetchone() is not None


def check_health() -> dict:
    """Report DB and pgvector status. Never includes exception text."""
    db_ok = False
    vector_ok = False
    try:
        with connection.cursor() as cur:
            cur.execute("SELECT 1")
        db_ok = True
    except Exception:
        logger.exception("health: database check failed")
    if db_ok:
        try:
            vector_ok = pgvector_installed()
        except Exception:
            logger.exception("health: pgvector check failed")
    return {
        "status": "ok" if db_ok and vector_ok else "degraded",
        "db": db_ok,
        "pgvector": vector_ok,
    }


class HealthView(APIView):
    def get(self, request):
        body = check_health()
        return Response(body, status=200 if body["status"] == "ok" else 503)
