"""Serializers for AI chat conversations, messages, and query history."""

from rest_framework import serializers

from chat.models import ChatMessage, Conversation


class ChatMessageSerializer(serializers.ModelSerializer):
    """Serializer for user and assistant messages with RAG telemetry."""

    class Meta:
        model = ChatMessage
        fields = (
            "id",
            "conversation",
            "role",
            "content",
            "sources",
            "top_k_used",
            "cache_hit",
            "embedding_time_ms",
            "retrieval_time_ms",
            "llm_time_ms",
            "response_latency_ms",
            "llm_model",
            "created_at",
        )
        read_only_fields = fields


class ConversationSummarySerializer(serializers.ModelSerializer):
    """Serializer for conversation sidebar items."""

    message_count = serializers.IntegerField(read_only=True)
    last_message_preview = serializers.CharField(read_only=True)

    class Meta:
        model = Conversation
        fields = (
            "id",
            "title",
            "message_count",
            "last_message_preview",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields


class ConversationCreateSerializer(serializers.Serializer):
    """Validate new conversation creation payload."""

    title = serializers.CharField(max_length=255, required=False, default="New Conversation")


class SendChatMessageSerializer(serializers.Serializer):
    """Validate chat query submission."""

    query = serializers.CharField(min_length=1, max_length=4000)
    conversation_id = serializers.UUIDField(required=False, allow_null=True)
    document_ids = serializers.ListField(
        child=serializers.UUIDField(),
        required=False,
        allow_empty=True,
    )
    top_k = serializers.IntegerField(min_value=1, max_value=20, required=False, allow_null=True)
