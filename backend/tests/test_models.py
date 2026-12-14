import uuid

import pytest
from django.db import DataError, IntegrityError, connection, transaction
from pgvector.django import CosineDistance

from rag.models import Chunk, Document, PipelineStage

DIM = 384


def vec(*head):
    """A 384-dim vector starting with `head`, rest zeros."""
    return list(head) + [0.0] * (DIM - len(head))


def make_doc(session_id="s1", content_hash="h1", **kw):
    return Document.objects.create(
        session_id=session_id,
        filename="a.txt",
        file_type="txt",
        size_bytes=10,
        char_count=10,
        content_hash=content_hash,
        **kw,
    )


def make_chunk(doc, index=0, embedding=None, content="text"):
    return Chunk.objects.create(
        document=doc,
        index=index,
        content=content,
        char_count=len(content),
        token_count=1,
        embedding=embedding,
    )


@pytest.mark.django_db
def test_vector_extension_enabled():
    with connection.cursor() as cur:
        cur.execute("SELECT 1 FROM pg_extension WHERE extname = 'vector'")
        assert cur.fetchone() is not None


@pytest.mark.django_db
def test_document_defaults():
    doc = make_doc()
    assert isinstance(doc.id, uuid.UUID)
    assert doc.status == "pending"


@pytest.mark.django_db
def test_duplicate_hash_same_session_rejected():
    make_doc("s1", "h1")
    with pytest.raises(IntegrityError), transaction.atomic():
        make_doc("s1", "h1")


@pytest.mark.django_db
def test_duplicate_hash_other_session_allowed():
    make_doc("s1", "h1")
    make_doc("s2", "h1")
    assert Document.objects.count() == 2


@pytest.mark.django_db
def test_chunk_embedding_roundtrip():
    chunk = make_chunk(make_doc(), embedding=vec(0.25, -0.5, 1.0))
    chunk.refresh_from_db()
    assert len(chunk.embedding) == DIM
    assert abs(chunk.embedding[0] - 0.25) < 1e-6
    assert abs(chunk.embedding[1] + 0.5) < 1e-6


@pytest.mark.django_db
def test_wrong_dimension_embedding_rejected():
    with pytest.raises((DataError, ValueError)), transaction.atomic():
        make_chunk(make_doc(), embedding=[0.1] * 10)


@pytest.mark.django_db
def test_delete_document_cascades_chunks_and_stages():
    doc = make_doc()
    make_chunk(doc, 0)
    make_chunk(doc, 1)
    PipelineStage.objects.create(document=doc, name="chunking")
    doc.delete()
    assert Chunk.objects.count() == 0
    assert PipelineStage.objects.count() == 0


@pytest.mark.django_db
def test_chunk_index_unique_per_document():
    doc = make_doc()
    make_chunk(doc, 0)
    with pytest.raises(IntegrityError), transaction.atomic():
        make_chunk(doc, 0)


@pytest.mark.django_db
def test_cosine_search_orders_nearest_first_and_filters_session():
    with connection.cursor() as cur:  # exact results: the vector index is approximate
        cur.execute("SET LOCAL enable_indexscan = off")
    a, b = make_doc("a", "h"), make_doc("b", "h")
    near = make_chunk(a, 0, vec(1.0, 0.1), "near")
    far = make_chunk(a, 1, vec(0.0, 1.0), "far")
    make_chunk(b, 0, vec(1.0, 0.0), "other-session-best-match")

    results = list(
        Chunk.objects.filter(document__session_id="a").order_by(
            CosineDistance("embedding", vec(1.0, 0.0))
        )
    )
    assert [c.id for c in results] == [near.id, far.id]
