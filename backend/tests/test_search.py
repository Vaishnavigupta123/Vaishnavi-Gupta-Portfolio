import pytest
from django.db import connection

from rag.models import Chunk, Document, Status
from rag.services.embeddings import EmbeddingError
from tests.fixtures import make_txt
from tests.test_documents_api import A, B, client, upload

SEARCH = "/api/rag/search/"

pytestmark = pytest.mark.django_db


def add(text, name, session=A):
    """Ingest a TXT through the real upload pipeline and return the document id."""
    res = upload(client(session), name, make_txt(text))
    assert res.status_code == 201
    return res.json()["id"]


def search(payload, session=A):
    return client(session).post(SEARCH, payload, format="json")


def test_best_match_comes_first_with_scores_descending():
    add("Bananas ripen quickly in warm kitchens.", "fruit.txt")
    add("Postgres stores vectors with pgvector.", "db.txt")
    res = search({"query": "where are vectors stored in postgres"})
    assert res.status_code == 200
    body = res.json()
    assert [r["filename"] for r in body["results"]] == ["db.txt", "fruit.txt"]
    scores = [r["score"] for r in body["results"]]
    assert scores == sorted(scores, reverse=True)
    top = body["results"][0]
    assert top["content"] == "Postgres stores vectors with pgvector."
    assert top["index"] == 0
    assert top["document_id"] and top["chunk_id"]
    assert body["candidates"] == 2
    assert body["model"] == "fake-embedder"
    assert body["dimensions"] == 384
    assert body["embedding_ms"] >= 0 and body["search_ms"] >= 0


def test_another_sessions_closer_chunks_never_shrink_or_leak_into_results(fake_embedder):
    add("Vectors are stored somewhere.", "mine.txt")
    other = Document.objects.create(
        session_id=B, filename="theirs.txt", file_type="txt", size_bytes=1,
        content_hash="x" * 64, status=Status.COMPLETED,
    )
    question = "exact question words"
    # Many different vectors, all closer than ours: more than the index looks at in one pass.
    texts = [f"{question} extra{i}" for i in range(200)]
    Chunk.objects.bulk_create(
        Chunk(
            document=other, index=i, content=text, char_count=len(text), token_count=4,
            embedding=fake_embedder.embed_query(text), embedding_model=fake_embedder.model_name,
            embedding_dimension=384,
        )
        for i, text in enumerate(texts)
    )
    # Push the planner towards the vector index, which can lose rows when filtering by session.
    with connection.cursor() as cur:
        cur.execute("SET LOCAL enable_seqscan = off")
        cur.execute("SET LOCAL enable_sort = off")

    body = search({"query": question}).json()

    assert [r["filename"] for r in body["results"]] == ["mine.txt"]
    assert body["candidates"] == 1


def test_top_k_limits_results():
    for i in range(4):
        add(f"retrieval note number {i}", f"n{i}.txt")
    assert len(search({"query": "retrieval note", "top_k": 2}).json()["results"]) == 2


def test_threshold_can_exclude_everything():
    add("Bananas ripen quickly.", "fruit.txt")
    res = search({"query": "database indexes", "threshold": 0.99})
    assert res.status_code == 200
    assert res.json()["results"] == []
    assert res.json()["candidates"] == 1


def test_document_filter():
    add("retrieval in the first file", "one.txt")
    second = add("retrieval in the second file", "two.txt")
    body = search({"query": "retrieval", "document_id": second}).json()
    assert [r["filename"] for r in body["results"]] == ["two.txt"]
    assert body["candidates"] == 1


@pytest.mark.parametrize("document_id", ["foreign", "00000000-0000-0000-0000-000000000000"])
def test_unknown_or_foreign_document_is_404(document_id):
    foreign = add("private text", "theirs.txt", session=B)
    if document_id == "foreign":
        document_id = foreign
    assert search({"query": "text", "document_id": document_id}).status_code == 404


def test_unembedded_and_unfinished_documents_are_skipped():
    old = add("retrieval from before embeddings existed", "old.txt")
    Chunk.objects.filter(document_id=old).update(embedding=None, embedding_model="")
    failed = add("retrieval from a failed upload", "failed.txt")
    Document.objects.filter(id=failed).update(status=Status.FAILED)
    body = search({"query": "retrieval"}).json()
    assert body["results"] == []
    assert body["candidates"] == 0


@pytest.mark.parametrize(
    "payload,code",
    [
        ({}, "invalid_query"),
        ({"query": "  "}, "invalid_query"),
        ({"query": "x" * 501}, "invalid_query"),
        ({"query": 5}, "invalid_query"),
        ({"query": "a", "top_k": 0}, "invalid_config"),
        ({"query": "a", "top_k": 11}, "invalid_config"),
        ({"query": "a", "top_k": "many"}, "invalid_config"),
        ({"query": "a", "threshold": 2}, "invalid_config"),
        ({"query": "a", "threshold": "nan"}, "invalid_config"),
        ({"query": "a", "document_id": "not-a-uuid"}, "invalid_config"),
        (["a"], "invalid_query"),
    ],
)
def test_invalid_input_is_400(payload, code):
    res = search(payload)
    assert res.status_code == 400
    assert res.json()["code"] == code


def test_missing_session_is_400():
    assert client(None).post(SEARCH, {"query": "a"}, format="json").status_code == 400


def test_embedding_failure_is_503(fake_embedder, monkeypatch):
    def boom(text):
        raise EmbeddingError("secret internal detail")

    monkeypatch.setattr(fake_embedder, "embed_query", boom)
    res = search({"query": "anything"})
    assert res.status_code == 503
    assert res.json()["code"] == "embedding_unavailable"
    assert "secret" not in res.content.decode()
