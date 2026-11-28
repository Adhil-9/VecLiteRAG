"""Admin registrations for documents and chunks."""

from django.contrib import admin

from documents.models import Document, DocumentChunk


@admin.register(Document)
class DocumentAdmin(admin.ModelAdmin):
    """Admin configuration for uploaded PDF documents."""

    list_display = (
        "title",
        "user",
        "status",
        "page_count",
        "chunk_count",
        "embedding_model",
        "created_at",
    )
    list_filter = ("status", "embedding_model")
    search_fields = ("title", "user__username")


@admin.register(DocumentChunk)
class DocumentChunkAdmin(admin.ModelAdmin):
    """Admin configuration for indexed document chunks."""

    list_display = ("document", "chunk_index", "page_number", "token_estimate", "created_at")
    list_filter = ("page_number",)
