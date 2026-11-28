"""Serializers for rag_engine vector search, RAG query, and configuration."""

from rest_framework import serializers

from rag_engine.models import RAGConfig


class RAGConfigSerializer(serializers.ModelSerializer):
    """Validate and serialize user RAG model and chunking configuration."""

    class Meta:
        model = RAGConfig
        fields = (
            "embedding_model",
            "llm_model",
            "chunk_size",
            "chunk_overlap",
            "default_top_k",
            "temperature",
            "updated_at",
        )
        read_only_fields = ("updated_at",)

    def validate_chunk_size(self, value: int) -> int:
        if not 200 <= value <= 4000:
            raise serializers.ValidationError("Chunk size must be between 200 and 4000.")
        return value

    def validate_chunk_overlap(self, value: int) -> int:
        if not 0 <= value <= 1000:
            raise serializers.ValidationError("Chunk overlap must be between 0 and 1000.")
        return value

    def validate_default_top_k(self, value: int) -> int:
        if not 1 <= value <= 20:
            raise serializers.ValidationError("Default Top-K must be between 1 and 20.")
        return value

    def validate_temperature(self, value: float) -> float:
        if not 0.0 <= value <= 1.5:
            raise serializers.ValidationError("Temperature must be between 0.0 and 1.5.")
        return value

    def validate(self, attrs: dict) -> dict:
        chunk_size = attrs.get("chunk_size", getattr(self.instance, "chunk_size", 800))
        chunk_overlap = attrs.get(
            "chunk_overlap", getattr(self.instance, "chunk_overlap", 150)
        )
        if chunk_overlap >= chunk_size:
            raise serializers.ValidationError(
                {"chunk_overlap": "Chunk overlap must be smaller than chunk size."}
            )
        return attrs


class SimilaritySearchRequestSerializer(serializers.Serializer):
    """Validate PGVector semantic similarity search request."""

    query = serializers.CharField(min_length=1, max_length=2000)
    top_k = serializers.IntegerField(min_value=1, max_value=20, required=False)
    document_ids = serializers.ListField(
        child=serializers.UUIDField(),
        required=False,
        allow_empty=True,
    )


class RAGQueryRequestSerializer(SimilaritySearchRequestSerializer):
    """Validate end-to-end RAG query pipeline request."""

    include_answer = serializers.BooleanField(required=False, default=True)
