"""Deterministic embedder for tests: texts that share words get similar vectors."""
import hashlib
import math
import re

from rag.models import EMBEDDING_DIMENSIONS


class FakeEmbedder:
    model_name = "fake-embedder"
    dimensions = EMBEDDING_DIMENSIONS

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return [self.embed_query(t) for t in texts]

    def embed_query(self, text: str) -> list[float]:
        vector = [0.0] * self.dimensions
        for word in re.findall(r"\w+", text.lower()):
            slot = int(hashlib.md5(word.encode("utf-8")).hexdigest(), 16) % self.dimensions
            vector[slot] += 1.0
        norm = math.sqrt(sum(x * x for x in vector))
        if not norm:  # cosine distance is undefined for a zero vector
            vector[0], norm = 1.0, 1.0
        return [x / norm for x in vector]
