"""Semantic search: embed the question, then cosine similarity in pgvector."""
import time
import uuid

from django.db.models import F, Value
from pgvector.django import CosineDistance

from rag.models import Chunk, Status

from . import embeddings


def search(
    session_id: str,
    query: str,
    top_k: int = 5,
    threshold: float = 0.0,
    document_id: uuid.UUID | None = None,
) -> dict:
    """The session's chunks closest to the question, best first. May raise EmbeddingError."""
    embedder = embeddings.get_embedder()
    started = time.perf_counter()
    vector = embedder.embed_query(query)
    embedded = time.perf_counter()

    searchable = Chunk.objects.filter(
        document__session_id=session_id,
        document__status=Status.COMPLETED,
        embedding__isnull=False,
        # vectors from different models cannot be compared
        embedding_model=embedder.model_name,
    )
    if document_id:
        searchable = searchable.filter(document_id=document_id)

    candidates = searchable.count()
    # Exact search on purpose. The HNSW index is approximate and picks neighbours from
    # everyone's chunks before filtering, so it can miss a session's own rows. One session
    # holds at most a few documents, so comparing all of its chunks is quick and complete.
    # The "+ 0" keeps PostgreSQL from using that index for the ordering.
    nearest = list(
        searchable.annotate(distance=CosineDistance("embedding", vector))
        .select_related("document")
        .order_by((F("distance") + Value(0.0)).asc())[:top_k]
    )
    finished = time.perf_counter()

    results = [
        {
            "chunk_id": str(chunk.id),
            "document_id": str(chunk.document_id),
            "filename": chunk.document.filename,
            "index": chunk.index,
            "content": chunk.content,
            "score": round(1 - chunk.distance, 4),
        }
        for chunk in nearest
        if 1 - chunk.distance >= threshold
    ]
    return {
        "query": query,
        "model": embedder.model_name,
        "dimensions": embedder.dimensions,
        "embedding_ms": round((embedded - started) * 1000),
        "search_ms": round((finished - embedded) * 1000),
        "candidates": candidates,
        "results": results,
    }
