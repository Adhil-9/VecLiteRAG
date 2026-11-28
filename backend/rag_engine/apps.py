"""App configuration for rag_engine."""

from django.apps import AppConfig


class RagEngineConfig(AppConfig):
    """Configuration for the embeddings, PGVector, and LLM pipeline application."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "rag_engine"
