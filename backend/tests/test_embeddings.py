import pytest

from rag.services import embeddings


class StubModel:
    """Stands in for fastembed.TextEmbedding so no model is downloaded."""

    def __init__(self, size=384):
        self.size = size

    def passage_embed(self, texts):
        return ([0.1] * self.size for _ in texts)

    def query_embed(self, text):
        return iter([[0.2] * self.size])


class BrokenModel:
    def passage_embed(self, texts):
        raise RuntimeError("onnx blew up")

    def query_embed(self, text):
        raise RuntimeError("onnx blew up")


def make(model):
    return embeddings.FastEmbedder("test-model", cache_dir="unused", model=model)


def test_vectors_have_the_configured_size():
    embedder = make(StubModel())
    vectors = embedder.embed_documents(["a", "b"])
    assert [len(v) for v in vectors] == [384, 384]
    assert len(embedder.embed_query("a")) == 384
    assert embedder.dimensions == 384
    assert embedder.model_name == "test-model"


@pytest.mark.parametrize("call", [lambda e: e.embed_documents(["a"]), lambda e: e.embed_query("a")])
def test_wrong_vector_size_is_an_embedding_error(call):
    with pytest.raises(embeddings.EmbeddingError):
        call(make(StubModel(size=10)))


@pytest.mark.parametrize("call", [lambda e: e.embed_documents(["a"]), lambda e: e.embed_query("a")])
def test_model_failure_is_an_embedding_error(call):
    with pytest.raises(embeddings.EmbeddingError):
        call(make(BrokenModel()))
