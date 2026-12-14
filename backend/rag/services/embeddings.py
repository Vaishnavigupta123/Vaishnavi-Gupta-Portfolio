"""Turns text into vectors with a local model. The only module that knows about fastembed."""
import logging
import threading

from django.conf import settings

from rag.models import EMBEDDING_DIMENSIONS

logger = logging.getLogger(__name__)


class EmbeddingError(Exception):
    """The model could not be loaded or did not produce usable vectors."""


class FastEmbedder:
    def __init__(self, model_name: str, cache_dir: str, model=None):
        self.model_name = model_name
        self.dimensions = EMBEDDING_DIMENSIONS
        self._cache_dir = cache_dir
        self._model = model
        self._lock = threading.Lock()

    def _load(self):
        # Loaded on first use: the first call downloads the model, later ones read the cache.
        with self._lock:
            if self._model is None:
                from fastembed import TextEmbedding

                self._model = TextEmbedding(model_name=self.model_name, cache_dir=self._cache_dir)
            return self._model

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        """Vectors for stored chunks, in the same order as the texts."""
        return self._run(lambda model: list(model.passage_embed(texts)))

    def embed_query(self, text: str) -> list[float]:
        """Vector for a search question."""
        return self._run(lambda model: list(model.query_embed(text)))[0]

    def _run(self, call) -> list[list[float]]:
        try:
            vectors = [[float(x) for x in vector] for vector in call(self._load())]
        except Exception as exc:
            raise EmbeddingError(f"embedding model {self.model_name} failed") from exc
        if any(len(v) != self.dimensions for v in vectors):
            raise EmbeddingError(
                f"embedding model {self.model_name} does not produce {self.dimensions} dimensions"
            )
        return vectors


_embedder = None
_embedder_lock = threading.Lock()


def get_embedder() -> FastEmbedder:
    """One embedder per process, so the model is loaded only once."""
    global _embedder
    with _embedder_lock:
        if _embedder is None:
            _embedder = FastEmbedder(settings.EMBEDDING_MODEL, str(settings.EMBEDDING_CACHE_DIR))
        return _embedder
