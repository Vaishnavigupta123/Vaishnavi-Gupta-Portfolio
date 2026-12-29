import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from rag.models import Chunk, Document
from tests.fixtures import make_docx, make_pdf, make_txt

A = "session-aaaaaaaaaaaaaaaa"
B = "session-bbbbbbbbbbbbbbbb"
UPLOAD = "/api/rag/documents/upload/"
LIST = "/api/rag/documents/"
PARA = "\n\n".join(("Paragraph %d about retrieval. " % i) * 6 for i in range(10))

pytestmark = pytest.mark.django_db


def client(session=A):
    c = APIClient()
    if session:
        c.credentials(HTTP_X_SESSION_ID=session)
    return c


def upload(c, name="a.txt", data=None, **fields):
    data = make_txt(PARA) if data is None else data
    return c.post(UPLOAD, {"file": SimpleUploadedFile(name, data), **fields}, format="multipart")


def test_upload_txt_then_list_shows_completed_document_with_stages():
    c = client()
    res = upload(c)
    assert res.status_code == 201
    body = res.json()
    assert body["status"] == "completed"
    assert body["chunk_count"] > 0
    assert [s["name"] for s in body["stages"]] == ["ingestion", "extraction", "chunking", "embedding"]

    listing = c.get(LIST).json()
    assert listing["count"] == 1
    assert listing["results"][0]["id"] == body["id"]
    assert listing["results"][0]["filename"] == "a.txt"


def test_upload_pdf_and_docx():
    c = client()
    assert upload(c, "a.pdf", make_pdf("Retrieval text. " * 50)).status_code == 201
    assert upload(c, "a.docx", make_docx([PARA])).status_code == 201
    assert c.get(LIST).json()["count"] == 2


def test_custom_chunk_settings_are_applied():
    c = client()
    body = upload(c, chunk_size="200", chunk_overlap="20", strategy="fixed").json()
    chunks = c.get(f"{LIST}{body['id']}/chunks/").json()["results"]
    assert chunks[0]["char_count"] == 200
    stage = [s for s in body["stages"] if s["name"] == "chunking"][0]
    assert stage["details"]["strategy"] == "fixed"
    assert stage["details"]["size"] == 200


@pytest.mark.parametrize(
    "fields",
    [
        {"chunk_size": "100", "chunk_overlap": "100"},
        {"chunk_size": "50"},
        {"chunk_size": "99999"},
        {"chunk_size": "abc"},
        {"strategy": "magic"},
    ],
)
def test_invalid_chunk_settings_rejected(fields):
    res = upload(client(), **fields)
    assert res.status_code == 400
    assert res.json()["code"] == "invalid_config"
    assert Document.objects.count() == 0


@pytest.mark.parametrize(
    "name,data,code",
    [
        ("virus.exe", b"MZ...", "unsupported_type"),
        ("a.pdf", b"just text", "corrupt"),
        ("a.txt", b"", "empty"),
        ("a.txt", b"a" * (5 * 1024 * 1024 + 1), "too_large"),
    ],
)
def test_rejected_uploads_return_400_with_code(name, data, code):
    res = upload(client(), name, data)
    assert res.status_code == 400
    assert res.json()["code"] == code
    assert Document.objects.count() == 0


def test_missing_file_field_is_400():
    res = client().post(UPLOAD, {}, format="multipart")
    assert res.status_code == 400
    assert res.json()["code"] == "no_file"


def test_missing_session_header_is_400():
    assert upload(client(session=None)).status_code == 400
    assert client(session=None).get(LIST).status_code == 400


def test_duplicate_upload_returns_409_and_keeps_one_document():
    c = client()
    first = upload(c).json()
    res = upload(c)
    assert res.status_code == 409
    assert res.json()["code"] == "duplicate"
    assert res.json()["document_id"] == first["id"]
    assert Document.objects.count() == 1


def test_same_file_in_other_session_is_allowed():
    assert upload(client(A)).status_code == 201
    assert upload(client(B)).status_code == 201


def test_failed_document_can_be_reuploaded_and_replaces_failed_row():
    c = client()
    blank = make_pdf("")
    first = upload(c, "a.pdf", blank).json()
    assert first["status"] == "failed"
    assert "No readable text" in first["error_message"]
    second = upload(c, "a.pdf", blank)
    assert second.status_code == 201
    assert Document.objects.count() == 1
    assert str(Document.objects.get().id) == second.json()["id"]


def test_sixth_document_in_a_session_is_rejected():
    c = client()
    for i in range(5):
        assert upload(c, "d.txt", make_txt(PARA + str(i))).status_code == 201
    res = upload(c, "d.txt", make_txt(PARA + "extra"))
    assert res.status_code == 409
    assert res.json()["code"] == "document_limit"


def test_chunks_endpoint_is_ordered_and_paginated():
    c = client()
    body = upload(c, data=make_txt("word " * 3000), chunk_size="100", chunk_overlap="0").json()
    page1 = c.get(f"{LIST}{body['id']}/chunks/").json()
    assert page1["count"] == body["chunk_count"] > 50
    assert len(page1["results"]) == 50
    assert page1["next"]
    assert [r["index"] for r in page1["results"]] == list(range(50))
    assert set(page1["results"][0]) == {"id", "index", "content", "char_count", "token_count"}


def test_other_session_cannot_see_delete_or_read_chunks():
    doc = upload(client(A)).json()
    b = client(B)
    assert b.get(LIST).json()["count"] == 0
    assert b.delete(f"{LIST}{doc['id']}/").status_code == 404
    assert b.get(f"{LIST}{doc['id']}/chunks/").status_code == 404
    assert Document.objects.count() == 1


def test_delete_removes_document_chunks_and_stages():
    c = client()
    doc = upload(c).json()
    assert c.delete(f"{LIST}{doc['id']}/").status_code == 204
    assert Document.objects.count() == 0
    assert Chunk.objects.count() == 0
    assert c.get(LIST).json()["count"] == 0


def test_unknown_document_id_is_404():
    assert client().delete(f"{LIST}00000000-0000-0000-0000-000000000000/").status_code == 404
    assert client().get(f"{LIST}not-a-uuid/chunks/").status_code == 404


def test_responses_never_contain_tracebacks():
    c = client()
    texts = [upload(c, "a.pdf", b"x").content, upload(c, "a.txt", b"").content, c.get(LIST).content]
    assert all(b"Traceback" not in t for t in texts)


def test_overlap_above_half_of_chunk_size_rejected():
    res = upload(client(), chunk_size="200", chunk_overlap="150")
    assert res.status_code == 400
    assert res.json()["code"] == "invalid_config"


def test_declared_oversize_body_rejected_before_reading_it():
    res = client().post(
        UPLOAD,
        {"file": SimpleUploadedFile("a.txt", b"hello")},
        format="multipart",
        CONTENT_LENGTH=str(10 * 1024 * 1024 * 1024),
    )
    assert res.status_code == 413
    assert res.json()["code"] == "too_large"


def test_stale_unfinished_document_can_be_reuploaded():
    from datetime import timedelta

    from django.utils import timezone

    c = client()
    first = upload(c).json()
    Document.objects.filter(id=first["id"]).update(
        status="processing", created_at=timezone.now() - timedelta(hours=1)
    )
    res = upload(c)
    assert res.status_code == 201
    assert Document.objects.count() == 1


def test_recent_unfinished_document_still_counts_as_duplicate():
    c = client()
    first = upload(c).json()
    Document.objects.filter(id=first["id"]).update(status="processing")
    assert upload(c).status_code == 409
