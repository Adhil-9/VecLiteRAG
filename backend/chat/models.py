"""Database models for AI chat conversations and grounded messages."""

import uuid
from django.conf import settings
from django.db import models


class Conversation(models.Model):
    """Represents a multi-turn RAG chat session owned by a user."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="conversations",
    )
    title = models.CharField(max_length=255, default="New Conversation")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        indexes = [
            models.Index(fields=["user", "-updated_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.title} ({self.user.username})"


class ChatMessage(models.Model):
    """Stores a user prompt or assistant RAG response with source citations and latency."""

    ROLE_USER = "user"
    ROLE_ASSISTANT = "assistant"
    ROLE_CHOICES = [
        (ROLE_USER, "User"),
        (ROLE_ASSISTANT, "Assistant"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    conversation = models.ForeignKey(
        Conversation,
        on_delete=models.CASCADE,
        related_name="messages",
    )
    role = models.CharField(max_length=16, choices=ROLE_CHOICES)
    content = models.TextField()
    sources = models.JSONField(default=list, blank=True)
    top_k_used = models.PositiveSmallIntegerField(null=True, blank=True)
    cache_hit = models.BooleanField(default=False)
    embedding_time_ms = models.FloatField(null=True, blank=True)
    retrieval_time_ms = models.FloatField(null=True, blank=True)
    llm_time_ms = models.FloatField(null=True, blank=True)
    response_latency_ms = models.FloatField(null=True, blank=True)
    llm_model = models.CharField(max_length=120, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
        indexes = [
            models.Index(fields=["conversation", "created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.role}: {self.content[:50]}"
