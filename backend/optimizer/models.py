"""Database models for adaptive Top-K policy and optimization decision logs."""

import uuid
from django.conf import settings
from django.db import models


class OptimizerPolicy(models.Model):
    """Per-user configurable thresholds for rule-based adaptive Top-K and Redis caching."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="optimizer_policy",
    )
    adaptive_enabled = models.BooleanField(default=True)
    cache_enabled = models.BooleanField(default=True)
    normal_top_k = models.PositiveSmallIntegerField(default=5)
    moderate_top_k = models.PositiveSmallIntegerField(default=3)
    high_top_k = models.PositiveSmallIntegerField(default=2)
    cpu_moderate_threshold = models.FloatField(default=65.0)
    cpu_high_threshold = models.FloatField(default=85.0)
    latency_moderate_threshold_ms = models.FloatField(default=1500.0)
    latency_high_threshold_ms = models.FloatField(default=3000.0)
    cache_ttl_seconds = models.PositiveIntegerField(default=3600)
    last_applied_top_k = models.PositiveSmallIntegerField(default=5)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"OptimizerPolicy({self.user.username}, adaptive={self.adaptive_enabled})"


class OptimizationLog(models.Model):
    """Records Top-K adaptation decisions alongside host resource & latency context."""

    TIER_NORMAL = "normal"
    TIER_MODERATE = "moderate"
    TIER_HIGH = "high"
    TIER_FIXED = "fixed"
    TIER_CHOICES = [
        (TIER_NORMAL, "Normal Load"),
        (TIER_MODERATE, "Moderate Load"),
        (TIER_HIGH, "High Load"),
        (TIER_FIXED, "Fixed Top-K"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="optimization_logs",
    )
    previous_top_k = models.PositiveSmallIntegerField()
    new_top_k = models.PositiveSmallIntegerField()
    load_tier = models.CharField(max_length=20, choices=TIER_CHOICES)
    reason = models.TextField()
    cpu_percent = models.FloatField()
    ram_percent = models.FloatField()
    recent_avg_latency_ms = models.FloatField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "-created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.previous_top_k} -> {self.new_top_k} ({self.load_tier})"
