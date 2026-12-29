import pytest
from django.db.utils import OperationalError
from rest_framework.test import APIClient

URL = "/api/rag/health/"


@pytest.mark.django_db
def test_health_ok():
    res = APIClient().get(URL)
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "db": True, "pgvector": True}


def test_health_db_down(monkeypatch):
    class BrokenConnection:
        def cursor(self):
            raise OperationalError("boom: password=secret host=internal")

    monkeypatch.setattr("rag.views.connection", BrokenConnection())
    res = APIClient().get(URL)
    assert res.status_code == 503
    assert res.json() == {"status": "degraded", "db": False, "pgvector": False}
    assert "Traceback" not in res.content.decode()
    assert "secret" not in res.content.decode()


@pytest.mark.django_db
def test_health_pgvector_missing(monkeypatch):
    monkeypatch.setattr("rag.views.pgvector_installed", lambda: False)
    res = APIClient().get(URL)
    assert res.status_code == 503
    assert res.json() == {"status": "degraded", "db": True, "pgvector": False}
