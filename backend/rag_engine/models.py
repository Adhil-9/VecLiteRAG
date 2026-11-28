"""Database models for configurable RAG engine parameters."""

from django.conf import settings
from django.db import models


def _default_embed_model() -> str:
    return getattr(settings, "OLLAMA_EMBED_MODEL", "nomic-embed-text")


def _default_llm_model() -> str:
    return getattr(settings, "OLLAMA_LLM_MODEL", "qwen2.5:1.5b")


def _default_chunk_size() -> int:
    return getattr(settings, "RAG_CHUNK_SIZE", 800)


def _default_chunk_overlap() -> int:
    return getattr(settings, "RAG_CHUNK_OVERLAP", 150)


class RAGConfig(models.Model):
    """Per-user configurable embedding model, LLM model, and retrieval defaults."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="rag_config",
    )
    embedding_model = models.CharField(max_length=120, default=_default_embed_model)
    llm_model = models.CharField(max_length=120, default=_default_llm_model)
    chunk_size = models.PositiveIntegerField(default=_default_chunk_size)
    chunk_overlap = models.PositiveIntegerField(default=_default_chunk_overlap)
    default_top_k = models.PositiveSmallIntegerField(default=5)
    temperature = models.FloatField(default=0.2)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "RAG Configuration"

    def __str__(self) -> str:
        return f"RAGConfig({self.user.username}: {self.llm_model} / {self.embedding_model})"
