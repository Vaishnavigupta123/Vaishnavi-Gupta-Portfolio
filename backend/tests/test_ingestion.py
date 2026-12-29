import math

import pytest

from rag.models import Chunk, Document, PipelineStage
from rag.services import ingestion
from rag.services.embeddings import EmbeddingError
from rag.services.ingestion import IngestionConfig, create_document, dispatch, run_ingestion
from tests.fixtures import make_docx, make_pdf, make_txt

CFG = IngestionConfig(strategy="recursive", size=300, overlap=30)
SESSION = "session-abcdefghij1234"
PARA = "\n\n".join(("Paragraph %d about retrieval. " % i) * 6 for i in range(10))


def ingest(filename, file_type, data, cfg=CFG, session=SESSION):
    doc = create_document(session, filename, file_type, data, cfg)
    run_ingestion(doc.id, data, cfg)
    doc.refresh_from_db()
    return doc


def stages(doc):
    return {s.name: s for s in doc.stages.all()}


@pytest.mark.django_db
def test_create_document_sets_metadata_and_pending_stages():
    data = make_txt("hello world")
    doc = create_document(SESSION, "a.txt", "txt", data, CFG)
    assert doc.status == "pending"
    assert doc.size_bytes == len(data)
    assert len(doc.content_hash) == 64
    assert doc.expires_at is not None
    s = stages(doc)
    assert set(s) == {"ingestion", "extraction", "chunking", "embedding"}
    assert s["ingestion"].status == "completed"
    assert s["extraction"].status == "pending"


@pytest.mark.django_db
@pytest.mark.parametrize(
    "filename,file_type,data",
    [
        ("a.txt", "txt", make_txt(PARA)),
        ("a.pdf", "pdf", make_pdf("Retrieval augmented generation. " * 40)),
        ("a.docx", "docx", make_docx([PARA])),
    ],
)
def test_happy_path_for_each_file_type(filename, file_type, data):
    doc = ingest(filename, file_type, data)
    assert doc.status == "completed"
    assert doc.char_count > 0
    n = doc.chunks.count()
    assert n > 1
    s = stages(doc)
    assert all(st.status == "completed" for st in s.values())
    assert all(st.duration_ms is not None for st in s.values() if st.name != "ingestion")
    assert s["chunking"].details["chunks"] == n
    assert s["chunking"].details["strategy"] == "recursive"
    assert s["chunking"].details["size"] == 300
    assert s["extraction"].details["chars"] == doc.char_count


@pytest.mark.django_db
def test_pdf_page_count_is_saved():
    doc = ingest("a.pdf", "pdf", make_pdf("page one text", "page two text"))
    assert doc.page_count == 2


@pytest.mark.django_db
def test_fixed_chunk_count_matches_math():
    text = "x" * 2000
    cfg = IngestionConfig("fixed", 800, 100)
    doc = ingest("a.txt", "txt", make_txt(text), cfg)
    assert doc.chunks.count() == math.ceil((2000 - 100) / 700)


@pytest.mark.django_db
def test_chunk_rows_store_content_offsets_and_counts():
    doc = ingest("a.txt", "txt", make_txt(PARA))
    first = doc.chunks.order_by("index").first()
    assert first.index == 0
    assert first.char_count == len(first.content)
    assert first.token_count >= 1
    assert first.metadata["start"] == 0


@pytest.mark.django_db
def test_blank_pdf_fails_with_readable_message():
    doc = ingest("a.pdf", "pdf", make_pdf(""))
    assert doc.status == "failed"
    assert "No readable text" in doc.error_message
    assert "Traceback" not in doc.error_message
    assert doc.chunks.count() == 0
    s = stages(doc)
    assert s["extraction"].status == "failed"
    assert s["chunking"].status == "pending"


@pytest.mark.django_db
def test_corrupt_pdf_fails_cleanly():
    doc = ingest("a.pdf", "pdf", b"%PDF-1.4 garbage that is not a pdf")
    assert doc.status == "failed"
    assert doc.chunks.count() == 0


@pytest.mark.django_db
def test_failure_in_chunking_leaves_no_chunks(monkeypatch):
    def boom(*a, **k):
        raise RuntimeError("secret internal detail")

    monkeypatch.setattr(ingestion, "chunk_text", boom)
    doc = ingest("a.txt", "txt", make_txt(PARA))
    assert doc.status == "failed"
    assert "secret" not in doc.error_message
    assert doc.chunks.count() == 0
    assert stages(doc)["chunking"].status == "failed"


@pytest.mark.django_db
def test_recursive_and_fixed_give_different_chunks():
    a = ingest("a.txt", "txt", make_txt(PARA), IngestionConfig("fixed", 300, 0), session="s" * 20)
    b = ingest("a.txt", "txt", make_txt(PARA), IngestionConfig("recursive", 300, 0), session="t" * 20)
    texts_a = [c.content for c in a.chunks.order_by("index")]
    texts_b = [c.content for c in b.chunks.order_by("index")]
    assert texts_a != texts_b


@pytest.mark.django_db(transaction=True)
def test_thread_backend_runs_in_background(settings):
    settings.INGESTION_BACKEND = "thread"
    data = make_txt(PARA)
    doc = create_document(SESSION, "a.txt", "txt", data, CFG)
    thread = dispatch(doc.id, data, CFG)
    assert thread is not None
    thread.join(timeout=20)
    doc.refresh_from_db()
    assert doc.status == "completed"
    assert Chunk.objects.filter(document=doc).count() > 1


@pytest.mark.django_db
def test_too_many_chunks_fails_with_readable_message(settings):
    settings.MAX_CHUNKS_PER_DOCUMENT = 5
    doc = ingest("a.txt", "txt", make_txt("word " * 2000), IngestionConfig("fixed", 100, 0))
    assert doc.status == "failed"
    assert "too many chunks" in doc.error_message.lower()
    assert doc.chunks.count() == 0


@pytest.mark.django_db
def test_every_chunk_gets_an_embedding():
    doc = ingest("a.txt", "txt", make_txt(PARA))
    assert doc.status == "completed"
    assert not doc.chunks.filter(embedding__isnull=True).exists()
    assert set(doc.chunks.values_list("embedding_model", flat=True)) == {"fake-embedder"}
    assert set(doc.chunks.values_list("embedding_dimension", flat=True)) == {384}
    stage = stages(doc)["embedding"]
    assert stage.status == "completed"
    assert stage.duration_ms is not None
    assert stage.details == {
        "model": "fake-embedder",
        "dimensions": 384,
        "embeddings": doc.chunks.count(),
        "truncated_chunks": 0,
    }


@pytest.mark.django_db
def test_chunks_are_embedded_in_small_batches(fake_embedder, monkeypatch):
    sizes = []
    real = fake_embedder.embed_documents
    monkeypatch.setattr(
        fake_embedder, "embed_documents", lambda texts: sizes.append(len(texts)) or real(texts)
    )
    doc = ingest("a.txt", "txt", make_txt("x" * 2000), IngestionConfig("fixed", 100, 0))
    assert doc.chunks.count() == 20
    assert sizes == [8, 8, 4]


@pytest.mark.django_db
def test_long_chunks_are_reported_as_truncated():
    cfg = IngestionConfig("fixed", 4000, 0)
    doc = ingest("a.txt", "txt", make_txt("word " * 1600), cfg)
    assert stages(doc)["embedding"].details["truncated_chunks"] >= 1


@pytest.mark.django_db
def test_embedding_failure_marks_the_document_failed(fake_embedder, monkeypatch):
    def boom(texts):
        raise EmbeddingError("secret internal detail")

    monkeypatch.setattr(fake_embedder, "embed_documents", boom)
    doc = ingest("a.txt", "txt", make_txt(PARA))
    assert doc.status == "failed"
    assert doc.error_message == "Could not create embeddings. Please try again."
    assert stages(doc)["chunking"].status == "completed"
    assert stages(doc)["embedding"].status == "failed"
