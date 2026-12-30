import httpx

from app.rag import embeddings


def test_embedding_post_retries_rate_limit(monkeypatch):
    class Client:
        def __init__(self):
            self.calls = 0

        def post(self, *_args, **_kwargs):
            self.calls += 1
            request = httpx.Request("POST", "https://example.com/embeddings")
            if self.calls == 1:
                return httpx.Response(429, request=request)
            return httpx.Response(200, request=request)

    client = Client()
    monkeypatch.setattr(embeddings.time, "sleep", lambda _delay: None)

    response = embeddings._post_with_retries(client, "https://example.com/embeddings")

    assert response.status_code == 200
    assert client.calls == 2


def test_transient_gemini_failure_falls_back_to_openrouter(monkeypatch):
    response = httpx.Response(
        503, request=httpx.Request("POST", "https://example.com/embeddings")
    )
    error = httpx.HTTPStatusError("Unavailable", request=response.request, response=response)
    monkeypatch.setattr(embeddings.settings, "GEMINI_API_KEY", "gemini-key")
    monkeypatch.setattr(embeddings.settings, "OPENROUTER_API_KEY", "openrouter-key")
    monkeypatch.setattr(embeddings, "_embed_gemini", lambda *_args, **_kwargs: (_ for _ in ()).throw(error))
    monkeypatch.setattr(
        embeddings,
        "_embed_openai_compatible",
        lambda texts, **_kwargs: [[0.0] * embeddings.EMBEDDING_DIMENSIONS for _ in texts],
    )

    vectors = embeddings.embed_texts(["one"], task_type="RETRIEVAL_DOCUMENT")

    assert len(vectors) == 1
    assert len(vectors[0]) == embeddings.EMBEDDING_DIMENSIONS
