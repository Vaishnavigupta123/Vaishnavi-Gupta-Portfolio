import hashlib
import json
import logging
import uuid
from collections.abc import Mapping
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, connection
from django.db.models import Count, Prefetch
from django.http import StreamingHttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.generics import ListAPIView
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Chunk, Document, PipelineStage, Status
from .serializers import ChunkSerializer, DocumentSerializer
from .services.answering import answer
from .services.chunking import STRATEGIES
from .services.embeddings import EmbeddingError
from .services.ingestion import IngestionConfig, create_document, dispatch
from .services.retrieval import search
from .services.validation import UploadRejected, validate_upload
from .session import get_session_id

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


# ----------------------------------------------------------------- documents
def error(code: str, detail: str, http_status: int, **extra) -> Response:
    return Response({"code": code, "detail": detail, **extra}, status=http_status)


def session_documents(session_id: str):
    stages = Prefetch("stages", queryset=PipelineStage.objects.order_by("id"))
    return (
        Document.objects.filter(session_id=session_id)
        .annotate(chunk_count=Count("chunks"))
        .prefetch_related(stages)
    )


def parse_config(data) -> IngestionConfig:
    """Read chunking options from the form; raise ValueError with a readable message."""
    strategy = data.get("strategy") or "recursive"
    try:
        size = int(data.get("chunk_size") or settings.DEFAULT_CHUNK_SIZE)
        overlap = int(data.get("chunk_overlap") or settings.DEFAULT_CHUNK_OVERLAP)
    except (TypeError, ValueError):
        raise ValueError("chunk_size and chunk_overlap must be whole numbers.") from None
    if strategy not in STRATEGIES:
        raise ValueError(f"strategy must be one of: {', '.join(STRATEGIES)}.")
    if not settings.MIN_CHUNK_SIZE <= size <= settings.MAX_CHUNK_SIZE:
        raise ValueError(
            f"chunk_size must be between {settings.MIN_CHUNK_SIZE} and {settings.MAX_CHUNK_SIZE}."
        )
    if not 0 <= overlap <= size // 2:
        raise ValueError("chunk_overlap must be between 0 and half of chunk_size.")
    return IngestionConfig(strategy, size, overlap)


class DocumentUploadView(APIView):
    parser_classes = [MultiPartParser]

    def post(self, request):
        session_id = get_session_id(request)

        # Refuse absurd bodies before Django spools them to disk.
        try:
            declared = int(request.META.get("CONTENT_LENGTH") or 0)
        except ValueError:
            declared = 0
        if declared > settings.MAX_UPLOAD_BYTES + 1024 * 1024:
            return error("too_large", "The upload is too large.", 413)

        upfile = request.FILES.get("file")
        if upfile is None:
            return error("no_file", "Attach a file in the 'file' field.", 400)
        try:
            config = parse_config(request.data)
        except ValueError as exc:
            return error("invalid_config", str(exc), 400)

        data = upfile.read(settings.MAX_UPLOAD_BYTES + 1)
        try:
            file_type = validate_upload(upfile.name, data)
        except UploadRejected as exc:
            return error(exc.code, exc.message, 400)

        content_hash = hashlib.sha256(data).hexdigest()
        existing = Document.objects.filter(session_id=session_id, content_hash=content_hash).first()
        if existing:
            stale = existing.status in (Status.PENDING, Status.PROCESSING) and (
                existing.created_at < timezone.now() - timedelta(seconds=settings.INGESTION_STALE_SECONDS)
            )
            if existing.status != Status.FAILED and not stale:
                return error(
                    "duplicate", "This file is already in your knowledge base.", 409,
                    document_id=str(existing.id),
                )
            existing.delete()  # a failed or abandoned attempt must not block a retry

        if Document.objects.filter(session_id=session_id).count() >= settings.MAX_DOCS_PER_SESSION:
            return error(
                "document_limit",
                f"You can keep up to {settings.MAX_DOCS_PER_SESSION} documents. Delete one first.",
                409,
            )

        try:
            doc = create_document(session_id, upfile.name, file_type, data, config)
        except IntegrityError:  # two identical uploads raced each other
            return error("duplicate", "This file is already in your knowledge base.", 409)

        dispatch(doc.id, data, config)
        fresh = session_documents(session_id).get(id=doc.id)
        return Response(DocumentSerializer(fresh).data, status=status.HTTP_201_CREATED)


class DocumentListView(ListAPIView):
    serializer_class = DocumentSerializer

    def get_queryset(self):
        return session_documents(get_session_id(self.request)).order_by("-created_at")


class DocumentDetailView(APIView):
    def delete(self, request, pk):
        doc = get_object_or_404(Document, pk=pk, session_id=get_session_id(request))
        doc.delete()  # chunks and stages cascade
        return Response(status=status.HTTP_204_NO_CONTENT)


class ChunkPagination(PageNumberPagination):
    page_size = 50


class DocumentChunksView(ListAPIView):
    serializer_class = ChunkSerializer
    pagination_class = ChunkPagination

    def get_queryset(self):
        doc = get_object_or_404(
            Document, pk=self.kwargs["pk"], session_id=get_session_id(self.request)
        )
        return Chunk.objects.filter(document=doc).order_by("index")


# -------------------------------------------------------------------- search
MAX_QUERY_CHARS = 500
DEFAULT_TOP_K = 5
MAX_TOP_K = 10


def parse_search_options(data) -> dict:
    """Read top_k, threshold and document_id; raise ValueError with a readable message."""
    top_k = data.get("top_k", DEFAULT_TOP_K)
    threshold = data.get("threshold", 0)
    document_id = data.get("document_id") or None
    try:
        top_k = int(str(top_k))
        threshold = float(str(threshold))
    except ValueError:
        raise ValueError("top_k and threshold must be numbers.") from None
    if not 1 <= top_k <= MAX_TOP_K:
        raise ValueError(f"top_k must be between 1 and {MAX_TOP_K}.")
    if not 0 <= threshold <= 1:
        raise ValueError("threshold must be between 0 and 1.")
    if document_id is not None:
        try:
            document_id = uuid.UUID(str(document_id))
        except ValueError:
            raise ValueError("document_id is not a valid id.") from None
    return {"top_k": top_k, "threshold": threshold, "document_id": document_id}


def run_search(request, default_threshold: float = 0):
    """Validate the question and search. Returns the result dict, or an error Response."""
    session_id = get_session_id(request)
    data = request.data
    query = data.get("query") if isinstance(data, Mapping) else None
    if not isinstance(query, str) or not 1 <= len(query.strip()) <= MAX_QUERY_CHARS:
        return error("invalid_query", f"Ask a question of 1 to {MAX_QUERY_CHARS} characters.", 400)
    try:
        options = parse_search_options({"threshold": default_threshold, **data})
    except ValueError as exc:
        return error("invalid_config", str(exc), 400)
    if options["document_id"]:
        get_object_or_404(Document, pk=options["document_id"], session_id=session_id)
    try:
        return search(session_id, query.strip(), **options)
    except EmbeddingError:
        logger.exception("search: embedding failed")
        return error("embedding_unavailable", "Search is not available right now.", 503)


class SearchView(APIView):
    parser_classes = [JSONParser]

    def post(self, request):
        found = run_search(request)
        return found if isinstance(found, Response) else Response(found)


# ----------------------------------------------------------------------- ask
def sse(events):
    """Format (event, data) pairs as server-sent events."""
    for name, data in events:
        yield f"event: {name}\ndata: {json.dumps(data)}\n\n"


class AskView(APIView):
    parser_classes = [JSONParser]

    def post(self, request):
        found = run_search(request, settings.ANSWER_MIN_SIMILARITY)
        if isinstance(found, Response):
            return found
        response = StreamingHttpResponse(
            sse(answer(get_session_id(request), found)), content_type="text/event-stream"
        )
        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"  # proxies must pass each piece on at once
        return response
