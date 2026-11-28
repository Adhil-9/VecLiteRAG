"""Admin registrations for rag_engine."""

from django.contrib import admin

from rag_engine.models import RAGConfig


@admin.register(RAGConfig)
class RAGConfigAdmin(admin.ModelAdmin):
    """Admin configuration for per-user RAG model settings."""

    list_display = (
        "user",
        "embedding_model",
        "llm_model",
        "default_top_k",
        "chunk_size",
        "updated_at",
    )
