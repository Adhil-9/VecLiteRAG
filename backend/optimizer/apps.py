"""App configuration for optimizer."""

from django.apps import AppConfig


class OptimizerConfig(AppConfig):
    """Configuration for the adaptive optimizer application."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "optimizer"
