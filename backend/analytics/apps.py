"""App configuration for analytics."""

from django.apps import AppConfig


class AnalyticsConfig(AppConfig):
    """Configuration for the performance analytics and benchmarking application."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "analytics"
