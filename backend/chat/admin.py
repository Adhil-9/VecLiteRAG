"""Admin registrations for chat conversations and messages."""

from django.contrib import admin

from chat.models import ChatMessage, Conversation


@admin.register(Conversation)
class ConversationAdmin(admin.ModelAdmin):
    """Admin configuration for chat conversations."""

    list_display = ("title", "user", "created_at", "updated_at")
    search_fields = ("title", "user__username")


@admin.register(ChatMessage)
class ChatMessageAdmin(admin.ModelAdmin):
    """Admin configuration for chat messages."""

    list_display = (
        "conversation",
        "role",
        "top_k_used",
        "cache_hit",
        "response_latency_ms",
        "created_at",
    )
    list_filter = ("role", "cache_hit")
