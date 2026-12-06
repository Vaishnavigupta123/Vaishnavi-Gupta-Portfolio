"""Ingestion pipeline: extract -> chunk, recording every stage in PipelineStage."""
import hashlib
import logging
import threading
import time
import uuid
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import timedelta

from django.conf import settings
from django.db import close_old_connections, transaction
from django.utils import timezone

from rag.models import Chunk, Document, PipelineStage, Status

from .chunking import chunk_text
from .extraction import ExtractionError, extract_text

logger = logging.getLogger(__name__)

STAGE_NAMES = ("ingestion", "extraction", "chunking")
GENERIC_ERROR = "Something went wrong while processing this file."
DOCUMENT_TTL = timedelta(hours=24)


class IngestionError(Exception):
    """A failure whose message is safe to show to the user."""


@dataclass
class IngestionConfig:
    strategy: str
    size: int
    overlap: int


def create_document(
    session_id: str, filename: str, file_type: str, data: bytes, config: IngestionConfig
) -> Document:
    """Create the Document and its stage rows. The upload step itself is already done."""
    now = timezone.now()
    with transaction.atomic():
        doc = Document.objects.create(
            session_id=session_id,
            filename=filename[:255],
            file_type=file_type,
            size_bytes=len(data),
            content_hash=hashlib.sha256(data).hexdigest(),
            expires_at=now + DOCUMENT_TTL,
        )
        for name in STAGE_NAMES:
            PipelineStage.objects.create(document=doc, name=name)
        PipelineStage.objects.filter(document=doc, name="ingestion").update(
            status=Status.COMPLETED,
            started_at=now,
            finished_at=now,
            duration_ms=0,
            details={"size_bytes": len(data), "file_type": file_type},
        )
    return doc


@contextmanager
def _stage(doc: Document, name: str):
    """Run a block as a pipeline stage: record status, timing and details."""
    stage = PipelineStage.objects.get(document=doc, name=name)
    stage.status = Status.PROCESSING
    stage.started_at = timezone.now()
    stage.save(update_fields=["status", "started_at"])
    details: dict = {}
    t0 = time.perf_counter()
    try:
        yield details
    except Exception:
        stage.status = Status.FAILED
        raise
    else:
        stage.status = Status.COMPLETED
    finally:
        stage.finished_at = timezone.now()
        stage.duration_ms = round((time.perf_counter() - t0) * 1000)
        stage.details = details
        stage.save(update_fields=["status", "finished_at", "duration_ms", "details"])


def run_ingestion(document_id: uuid.UUID, data: bytes, config: IngestionConfig) -> None:
    doc = Document.objects.get(id=document_id)
    doc.status = Status.PROCESSING
    doc.save(update_fields=["status"])
    try:
        with _stage(doc, "extraction") as details:
            result = extract_text(doc.file_type, data)
            details.update(chars=len(result.text), pages=result.page_count)

        with _stage(doc, "chunking") as details:
            chunks = chunk_text(result.text, config.strategy, config.size, config.overlap)
            if len(chunks) > settings.MAX_CHUNKS_PER_DOCUMENT:
                raise IngestionError(
                    f"This would create too many chunks ({len(chunks)}, max "
                    f"{settings.MAX_CHUNKS_PER_DOCUMENT}). Use a larger chunk size."
                )
            with transaction.atomic():
                Chunk.objects.bulk_create(
                    Chunk(
                        document=doc,
                        index=c.index,
                        content=c.content,
                        char_count=c.char_count,
                        token_count=c.token_count,
                        metadata={"start": c.start},
                    )
                    for c in chunks
                )
            details.update(
                strategy=config.strategy,
                size=config.size,
                overlap=config.overlap,
                chunks=len(chunks),
                avg_chunk_chars=round(sum(c.char_count for c in chunks) / len(chunks)),
            )

        doc.char_count = len(result.text)
        doc.page_count = result.page_count
        doc.status = Status.COMPLETED
        doc.save(update_fields=["char_count", "page_count", "status"])
    except Exception as exc:
        if isinstance(exc, (ExtractionError, IngestionError)):
            message = str(exc)
        else:
            logger.exception("ingestion failed for document %s", document_id)
            message = GENERIC_ERROR
        doc.status = Status.FAILED
        doc.error_message = message
        doc.save(update_fields=["status", "error_message"])


def dispatch(document_id: uuid.UUID, data: bytes, config: IngestionConfig):
    """Run the pipeline in the background (or inline in tests). Returns the thread, if any."""
    if settings.INGESTION_BACKEND == "inline":
        run_ingestion(document_id, data, config)
        return None

    def target():
        try:
            run_ingestion(document_id, data, config)
        finally:
            close_old_connections()

    thread = threading.Thread(target=target, daemon=True, name=f"ingest-{document_id}")
    thread.start()
    return thread
