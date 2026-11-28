"""Business logic for Nomic embeddings, PGVector similarity search, and Ollama RAG."""

import math
import time
from typing import Any
import httpx
from django.conf import settings
from django.db import connection
from pgvector.django import CosineDistance
from rest_framework.exceptions import ValidationError

from config.responses import build_module_status
from documents.models import Document, DocumentChunk
from rag_engine.models import RAGConfig
from rag_engine.serializers import RAGConfigSerializer


class EmbeddingGenerationError(Exception):
    """Raised when Ollama embedding generation fails or returns invalid vectors."""


class LLMGenerationError(Exception):
    """Raised when Ollama LLM generation fails or returns an invalid payload."""


def get_or_create_rag_config(user: Any) -> RAGConfig:
    """Fetch or initialize per-user RAG configuration defaults."""
    config, _ = RAGConfig.objects.get_or_create(user=user)
    return config


def update_rag_config(user: Any, validated_data: dict[str, Any]) -> dict[str, Any]:
    """Update per-user RAG configuration and return serialized fields."""
    config = get_or_create_rag_config(user)
    for field, value in validated_data.items():
        setattr(config, field, value.strip() if isinstance(value, str) else value)
    config.save()
    return RAGConfigSerializer(config).data


def _extract_vectors_from_embed_response(data: dict[str, Any]) -> list[list[float]]:
    """Parse Ollama /api/embed or /api/embeddings response payloads."""
    if isinstance(data.get("embeddings"), list):
        return data["embeddings"]
    if isinstance(data.get("embedding"), list):
        return [data["embedding"]]
    raise EmbeddingGenerationError("Ollama returned an unexpected embedding response format.")


def generate_embeddings(
    texts: list[str],
    model: str | None = None,
) -> list[list[float]]:
    """Generate dense vector embeddings for a batch of texts using Ollama."""
    if not texts:
        return []

    base_url = getattr(settings, "OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
    embed_model = model or getattr(settings, "OLLAMA_EMBED_MODEL", "nomic-embed-text")
    expected_dims = getattr(settings, "EMBEDDING_DIMENSIONS", 768)

    try:
        response = httpx.post(
            f"{base_url}/api/embed",
            json={"model": embed_model, "input": texts},
            timeout=120.0,
        )
        if response.status_code == 404:
            vectors: list[list[float]] = []
            for text in texts:
                legacy_resp = httpx.post(
                    f"{base_url}/api/embeddings",
                    json={"model": embed_model, "prompt": text},
                    timeout=120.0,
                )
                legacy_resp.raise_for_status()
                vectors.extend(_extract_vectors_from_embed_response(legacy_resp.json()))
        else:
            response.raise_for_status()
            vectors = _extract_vectors_from_embed_response(response.json())
    except httpx.ConnectError as exc:
        raise EmbeddingGenerationError(
            f"Unable to connect to Ollama at {base_url}. Ensure Ollama is running and '{embed_model}' is pulled."
        ) from exc
    except httpx.HTTPStatusError as exc:
        detail = exc.response.text[:200] if exc.response else str(exc)
        raise EmbeddingGenerationError(
            f"Ollama embedding request failed ({exc.response.status_code}): {detail}"
        ) from exc
    except httpx.HTTPError as exc:
        raise EmbeddingGenerationError(f"Ollama HTTP error during embedding: {exc}") from exc

    if len(vectors) != len(texts):
        raise EmbeddingGenerationError(
            f"Expected {len(texts)} embeddings from {embed_model}, received {len(vectors)}."
        )

    for idx, vec in enumerate(vectors):
        if len(vec) != expected_dims:
            raise EmbeddingGenerationError(
                f"Embedding dimension mismatch at index {idx}: expected {expected_dims}, got {len(vec)}."
            )

    return vectors


def _cosine_distance(vec_a: list[float], vec_b: list[float]) -> float:
    """Compute cosine distance (1 - cosine_similarity) for SQLite fallback."""
    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    denom = norm_a * norm_b
    if denom == 0.0:
        return 1.0
    similarity = dot / denom
    return max(0.0, min(2.0, 1.0 - similarity))


def _format_chunk_hit(chunk: DocumentChunk, distance: float) -> dict[str, Any]:
    """Serialize a retrieved DocumentChunk with similarity score."""
    similarity = max(0.0, min(1.0, 1.0 - float(distance)))
    return {
        "chunk_id": str(chunk.id),
        "document_id": str(chunk.document_id),
        "document_title": chunk.document.title,
        "page_number": chunk.page_number,
        "chunk_index": chunk.chunk_index,
        "similarity_score": round(similarity, 4),
        "content": chunk.content,
    }


def similarity_search(
    user: Any,
    query: str,
    top_k: int | None = None,
    document_ids: list[Any] | None = None,
) -> dict[str, Any]:
    """Embed a query and retrieve the top-K most relevant user document chunks."""
    cleaned_query = query.strip()
    if not cleaned_query:
        raise ValidationError({"query": "Query text cannot be empty."})

    config = get_or_create_rag_config(user)
    resolved_top_k = top_k or config.default_top_k
    embed_model = config.embedding_model

    embed_start = time.perf_counter()
    query_vector = generate_embeddings([cleaned_query], model=embed_model)[0]
    embedding_time_ms = round((time.perf_counter() - embed_start) * 1000.0, 2)

    retrieval_start = time.perf_counter()
    queryset = (
        DocumentChunk.objects.filter(
            user=user,
            document__status=Document.STATUS_INDEXED,
        )
        .exclude(embedding__isnull=True)
        .select_related("document")
    )
    if document_ids:
        queryset = queryset.filter(document_id__in=document_ids)

    if connection.vendor == "postgresql":
        vector_backend = "pgvector"
        matched = (
            queryset.annotate(distance=CosineDistance("embedding", query_vector))
            .order_by("distance")[:resolved_top_k]
        )
        results = [_format_chunk_hit(chunk, chunk.distance) for chunk in matched]
    else:
        vector_backend = "sqlite_cosine_fallback"
        scored: list[tuple[float, DocumentChunk]] = []
        for chunk in queryset:
            if chunk.embedding:
                dist = _cosine_distance(query_vector, chunk.embedding)
                scored.append((dist, chunk))
        scored.sort(key=lambda item: item[0])
        results = [
            _format_chunk_hit(chunk, dist) for dist, chunk in scored[:resolved_top_k]
        ]

    retrieval_time_ms = round((time.perf_counter() - retrieval_start) * 1000.0, 2)

    return {
        "query": cleaned_query,
        "top_k": resolved_top_k,
        "embedding_model": embed_model,
        "vector_backend": vector_backend,
        "embedding_time_ms": embedding_time_ms,
        "retrieval_time_ms": retrieval_time_ms,
        "results": results,
    }


def build_grounded_prompt(
    query: str,
    retrieved_chunks: list[dict[str, Any]],
) -> tuple[str, list[dict[str, Any]]]:
    """Assemble grounded context prompt and structured source references."""
    if not retrieved_chunks:
        return (
            "No indexed document excerpts matched the query. Inform the user that "
            "relevant context was not found in their uploaded PDF documents.",
            [],
        )

    context_blocks: list[str] = []
    sources: list[dict[str, Any]] = []
    for idx, hit in enumerate(retrieved_chunks, start=1):
        context_blocks.append(
            f"[Source {idx} | {hit['document_title']} | Page {hit['page_number']}]\n"
            f"{hit['content']}"
        )
        sources.append(
            {
                "source_number": idx,
                "chunk_id": hit["chunk_id"],
                "document_id": hit["document_id"],
                "document_title": hit["document_title"],
                "page_number": hit["page_number"],
                "chunk_index": hit["chunk_index"],
                "similarity_score": hit["similarity_score"],
                "excerpt": hit["content"][:240],
            }
        )

    context_text = "\n\n".join(context_blocks)
    prompt = (
        "You are VecLiteRAG, a precise document-grounded AI assistant.\n"
        "Answer the user's question strictly using ONLY the retrieved PDF excerpts below. "
        "Cite sources inline using [Source N, p. X]. If the answer is not present in the "
        "excerpts, explicitly say so without fabricating facts.\n\n"
        f"Retrieved Context:\n{context_text}\n\n"
        f"User Question: {query}\n\n"
        "Answer:"
    )
    return prompt, sources


def generate_ollama_answer(
    prompt: str,
    model: str | None = None,
    temperature: float = 0.2,
    history: list[dict[str, str]] | None = None,
) -> str:
    """Generate a grounded response using Ollama Qwen 2.5."""
    base_url = getattr(settings, "OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
    llm_model = model or getattr(settings, "OLLAMA_LLM_MODEL", "qwen2.5:1.5b")

    messages: list[dict[str, str]] = [
        {
            "role": "system",
            "content": (
                "You are VecLiteRAG. Provide concise, accurate answers grounded in the "
                "provided PDF context and cite source numbers and page numbers."
            ),
        }
    ]
    if history:
        messages.extend(history)
    messages.append({"role": "user", "content": prompt})

    try:
        response = httpx.post(
            f"{base_url}/api/chat",
            json={
                "model": llm_model,
                "messages": messages,
                "stream": False,
                "options": {"temperature": temperature},
            },
            timeout=180.0,
        )
        response.raise_for_status()
        data = response.json()
    except httpx.ConnectError as exc:
        raise LLMGenerationError(
            f"Unable to connect to Ollama at {base_url}. Ensure Ollama is running and '{llm_model}' is pulled."
        ) from exc
    except httpx.HTTPStatusError as exc:
        detail = exc.response.text[:200] if exc.response else str(exc)
        raise LLMGenerationError(
            f"Ollama generation failed ({exc.response.status_code}): {detail}"
        ) from exc
    except httpx.HTTPError as exc:
        raise LLMGenerationError(f"Ollama HTTP error during generation: {exc}") from exc

    content = (data.get("message") or {}).get("content", "").strip()
    if not content:
        raise LLMGenerationError(f"Ollama model '{llm_model}' returned an empty response.")
    return content


def execute_rag_query(
    user: Any,
    query: str,
    top_k: int | None = None,
    document_ids: list[Any] | None = None,
    include_answer: bool = True,
    history: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    """Execute the full RAG pipeline: embed -> PGVector search -> grounded Qwen 2.5 answer."""
    total_start = time.perf_counter()
    config = get_or_create_rag_config(user)

    search_result = similarity_search(
        user=user,
        query=query,
        top_k=top_k,
        document_ids=document_ids,
    )
    retrieved_chunks = search_result["results"]
    prompt, sources = build_grounded_prompt(search_result["query"], retrieved_chunks)

    llm_time_ms = 0.0
    answer: str | None = None

    if include_answer:
        if not retrieved_chunks:
            answer = (
                "No matching passages were found in your indexed PDF documents. "
                "Please upload and index a relevant PDF or rephrase your question."
            )
        else:
            llm_start = time.perf_counter()
            answer = generate_ollama_answer(
                prompt=prompt,
                model=config.llm_model,
                temperature=config.temperature,
                history=history,
            )
            llm_time_ms = round((time.perf_counter() - llm_start) * 1000.0, 2)

    total_time_ms = round((time.perf_counter() - total_start) * 1000.0, 2)

    return {
        "query": search_result["query"],
        "answer": answer,
        "sources": sources,
        "retrieved_chunks": retrieved_chunks,
        "top_k": search_result["top_k"],
        "embedding_model": config.embedding_model,
        "llm_model": config.llm_model,
        "vector_backend": search_result["vector_backend"],
        "timings": {
            "embedding_time_ms": search_result["embedding_time_ms"],
            "retrieval_time_ms": search_result["retrieval_time_ms"],
            "llm_time_ms": llm_time_ms,
            "total_time_ms": total_time_ms,
        },
    }


def get_vector_store_summary(user: Any) -> dict[str, Any]:
    """Return real PGVector chunk storage statistics for the authenticated user."""
    config = get_or_create_rag_config(user)
    user_docs = Document.objects.filter(user=user)
    user_chunks = DocumentChunk.objects.filter(user=user).select_related("document")

    total_docs = user_docs.count()
    indexed_docs = user_docs.filter(status=Document.STATUS_INDEXED).count()
    total_chunks = user_chunks.count()
    embedded_chunks = user_chunks.exclude(embedding__isnull=True).count()

    recent_chunks = [
        {
            "id": str(chunk.id),
            "document_id": str(chunk.document_id),
            "document_title": chunk.document.title,
            "chunk_index": chunk.chunk_index,
            "page_number": chunk.page_number,
            "token_estimate": chunk.token_estimate,
            "has_embedding": chunk.embedding is not None,
            "content_preview": chunk.content[:180],
            "created_at": chunk.created_at.isoformat(),
        }
        for chunk in user_chunks.order_by("-created_at")[:10]
    ]

    return {
        "total_documents": total_docs,
        "indexed_documents": indexed_docs,
        "total_chunks": total_chunks,
        "embedded_chunks": embedded_chunks,
        "embedding_model": config.embedding_model,
        "llm_model": config.llm_model,
        "embedding_dimensions": getattr(settings, "EMBEDDING_DIMENSIONS", 768),
        "vector_backend": (
            "pgvector" if connection.vendor == "postgresql" else "sqlite_cosine_fallback"
        ),
        "recent_chunks": recent_chunks,
    }


def check_ollama_connection(user: Any) -> dict[str, Any]:
    """Check whether the configured Ollama server is reachable and list pulled models."""
    base_url = getattr(settings, "OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
    config = get_or_create_rag_config(user)

    try:
        response = httpx.get(f"{base_url}/api/tags", timeout=3.0)
        response.raise_for_status()
        payload = response.json()
        models = [
            item.get("name", "")
            for item in payload.get("models", [])
            if item.get("name")
        ]
        return {
            "reachable": True,
            "base_url": base_url,
            "available_models": models,
            "configured_llm": config.llm_model,
            "configured_embedding_model": config.embedding_model,
            "error": None,
        }
    except Exception as exc:
        return {
            "reachable": False,
            "base_url": base_url,
            "available_models": [],
            "configured_llm": config.llm_model,
            "configured_embedding_model": config.embedding_model,
            "error": str(exc),
        }


def get_rag_module_status() -> dict[str, Any]:
    """Return readiness status for the rag_engine module."""
    return build_module_status(
        module="rag_engine",
        phase=4,
        summary="PGVector cosine similarity search, configurable RAG models, and grounded pipeline active.",
        capabilities=[
            "PGVector HNSW cosine similarity retrieval",
            "Configurable embedding model & LLM (RAGConfig)",
            "Grounded context assembly with page citations",
            "Ollama Qwen 2.5 answer generation pipeline",
        ],
        status="healthy",
    )
