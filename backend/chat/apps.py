"""App configuration for chat."""

from django.apps import AppConfig


class ChatConfig(AppConfig):
    """Configuration for the AI chat and conversation history application."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "chat"
