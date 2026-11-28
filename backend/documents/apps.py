"""App configuration for documents."""

from django.apps import AppConfig


class DocumentsConfig(AppConfig):
    """Configuration for PDF document management and chunking application."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "documents"
