"""Serializers for document upload, listing, and chunk inspection."""

from rest_framework import serializers

from documents.models import Document, DocumentChunk


class DocumentSerializer(serializers.ModelSerializer):
    """Serializer for uploaded PDF documents."""

    class Meta:
        model = Document
        fields = (
            "id",
            "title",
            "file_size_bytes",
            "page_count",
            "chunk_count",
            "status",
            "embedding_model",
            "error_message",
            "processing_time_ms",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields


class DocumentUploadSerializer(serializers.Serializer):
    """Validate multipart PDF upload request."""

    file = serializers.FileField()
    title = serializers.CharField(max_length=255, required=False, allow_blank=True)


class DocumentChunkSerializer(serializers.ModelSerializer):
    """Serializer for document text chunks without transferring raw vector arrays."""

    has_embedding = serializers.SerializerMethodField()

    class Meta:
        model = DocumentChunk
        fields = (
            "id",
            "chunk_index",
            "page_number",
            "content",
            "token_estimate",
            "has_embedding",
            "created_at",
        )
        read_only_fields = fields

    def get_has_embedding(self, obj: DocumentChunk) -> bool:
        return obj.embedding is not None
