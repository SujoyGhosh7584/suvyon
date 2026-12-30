"""
Embedding provider abstraction.

Generates vector embeddings for text chunks.
Supports Gemini (free) and OpenAI-compatible APIs.
"""

import math
import time

import httpx

from app.core.config import settings

EMBEDDING_DIMENSIONS = 768  # gemini-embedding-001 truncated via outputDimensionality
EMBEDDING_RETRY_ATTEMPTS = 3
RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504}


def _validate_embeddings(
    texts: list[str], vectors: list[list[float]]
) -> list[list[float]]:
    if len(vectors) != len(texts):
        raise RuntimeError(
            f"Embedding API returned {len(vectors)} vectors for {len(texts)} texts."
        )
    for index, vector in enumerate(vectors):
        if len(vector) != EMBEDDING_DIMENSIONS:
            raise RuntimeError(
                f"Embedding {index} has {len(vector)} dimensions; "
                f"expected {EMBEDDING_DIMENSIONS}."
            )
        if not all(math.isfinite(value) for value in vector):
            raise RuntimeError(f"Embedding {index} contains a non-finite value.")
    return vectors


def _post_with_retries(client: httpx.Client, url: str, **kwargs) -> httpx.Response:
    for attempt in range(EMBEDDING_RETRY_ATTEMPTS):
        try:
            response = client.post(url, **kwargs)
        except (httpx.TimeoutException, httpx.NetworkError):
            if attempt + 1 == EMBEDDING_RETRY_ATTEMPTS:
                raise
            time.sleep(0.5 * (2 ** attempt))
            continue

        if response.status_code not in RETRYABLE_STATUS_CODES:
            response.raise_for_status()
            return response
        if attempt + 1 == EMBEDDING_RETRY_ATTEMPTS:
            response.raise_for_status()
        retry_after = response.headers.get("Retry-After", "")
        delay = float(retry_after) if retry_after.isdigit() else 0.5 * (2 ** attempt)
        time.sleep(min(delay, 8))

    raise RuntimeError("Embedding request exhausted its retry attempts.")


def _embed_gemini(texts: list[str], *, task_type: str) -> list[list[float]]:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:batchEmbedContents?key={settings.GEMINI_API_KEY}"
    payload = {
        "requests": [
            {
                "model": "models/gemini-embedding-001",
                "content": {"parts": [{"text": t}]},
                "taskType": task_type,
                "outputDimensionality": EMBEDDING_DIMENSIONS,
            }
            for t in texts
        ]
    }
    with httpx.Client(timeout=60) as client:
        response = _post_with_retries(client, url, json=payload)
    embeddings = [item["values"] for item in response.json()["embeddings"]]
    return _validate_embeddings(texts, embeddings)


def _embed_openai_compatible(
    texts: list[str], base_url: str, api_key: str, model: str
) -> list[list[float]]:
    with httpx.Client(timeout=60) as client:
        response = _post_with_retries(
            client,
            f"{base_url}/embeddings",
            headers={"Authorization": f"Bearer {api_key}"},
            json={"input": texts, "model": model},
        )
        response.raise_for_status()

    data = response.json()["data"]
    vectors = [item["embedding"] for item in sorted(data, key=lambda x: x["index"])]
    return _validate_embeddings(texts, vectors)


def embed_texts(
    texts: list[str],
    *,
    task_type: str = "RETRIEVAL_DOCUMENT",
) -> list[list[float]]:
    """
    Embed a list of texts using the best available provider.
    Priority: Gemini → OpenRouter (nomic-embed)
    """
    if settings.GEMINI_API_KEY:
        try:
            return _embed_gemini(texts, task_type=task_type)
        except (httpx.TimeoutException, httpx.NetworkError, httpx.HTTPStatusError) as exc:
            retryable = not isinstance(exc, httpx.HTTPStatusError) or exc.response.status_code in RETRYABLE_STATUS_CODES
            if not retryable or not settings.OPENROUTER_API_KEY:
                raise
            return _embed_openai_compatible(
                texts,
                base_url="https://openrouter.ai/api/v1",
                api_key=settings.OPENROUTER_API_KEY,
                model="nomic-ai/nomic-embed-text-v1.5",
            )

    if settings.OPENROUTER_API_KEY:
        return _embed_openai_compatible(
            texts,
            base_url="https://openrouter.ai/api/v1",
            api_key=settings.OPENROUTER_API_KEY,
            model="nomic-ai/nomic-embed-text-v1.5",
        )

    raise RuntimeError(
        "No embedding provider configured. Set GEMINI_API_KEY or OPENROUTER_API_KEY."
    )


def embed_query(text: str) -> list[float]:
    """Embed a single query string."""
    return embed_texts([text], task_type="RETRIEVAL_QUERY")[0]
