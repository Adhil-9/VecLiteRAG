"""Database models for per-query latency telemetry and host resource snapshots."""

import uuid
from django.conf import settings
from django.db import models


class QueryMetric(models.Model):
    """Stores per-query latency breakdown, cache status, and host load at execution."""

    MODE_VECLITERAG = "vecliterag"
    MODE_TRADITIONAL = "traditional"
    MODE_CHOICES = [
        (MODE_VECLITERAG, "VecLiteRAG"),
        (MODE_TRADITIONAL, "Traditional RAG"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="query_metrics",
    )
    query_text = models.TextField()
    mode = models.CharField(
        max_length=20,
        choices=MODE_CHOICES,
        default=MODE_VECLITERAG,
    )
    top_k_used = models.PositiveSmallIntegerField(default=5)
    cache_hit = models.BooleanField(default=False)
    source_count = models.PositiveSmallIntegerField(default=0)
    embedding_time_ms = models.FloatField(default=0.0)
    retrieval_time_ms = models.FloatField(default=0.0)
    llm_time_ms = models.FloatField(default=0.0)
    total_time_ms = models.FloatField(default=0.0)
    cpu_percent = models.FloatField(default=0.0)
    ram_percent = models.FloatField(default=0.0)
    ram_available_gb = models.FloatField(default=0.0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "-created_at"]),
            models.Index(fields=["user", "mode", "-created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.mode} | {self.total_time_ms:.1f}ms | K={self.top_k_used}"


class ResourceSample(models.Model):
    """Stores timestamped psutil CPU and RAM telemetry snapshots."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    cpu_percent = models.FloatField()
    ram_percent = models.FloatField()
    ram_used_gb = models.FloatField()
    ram_total_gb = models.FloatField()
    ram_available_gb = models.FloatField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["-created_at"]),
        ]

    def __str__(self) -> str:
        return f"CPU {self.cpu_percent:.1f}% | RAM {self.ram_percent:.1f}%"


class BenchmarkResult(models.Model):
    """Stores actual side-by-side Traditional RAG vs VecLiteRAG benchmark metrics."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="benchmark_results",
    )
    name = models.CharField(max_length=200, default="Traditional vs VecLiteRAG")
    queries_tested = models.JSONField(default=list)
    total_runs_per_mode = models.PositiveIntegerField(default=0)
    fixed_top_k = models.PositiveSmallIntegerField(default=5)
    llm_model = models.CharField(max_length=120, blank=True, default="")
    embedding_model = models.CharField(max_length=120, blank=True, default="")

    traditional_avg_latency_ms = models.FloatField()
    traditional_p95_latency_ms = models.FloatField()
    traditional_avg_cpu_percent = models.FloatField()
    traditional_avg_ram_percent = models.FloatField()
    traditional_cache_hit_rate = models.FloatField(default=0.0)
    traditional_avg_similarity = models.FloatField(null=True, blank=True)
    traditional_avg_sources = models.FloatField(default=0.0)

    veclite_avg_latency_ms = models.FloatField()
    veclite_p95_latency_ms = models.FloatField()
    veclite_avg_cpu_percent = models.FloatField()
    veclite_avg_ram_percent = models.FloatField()
    veclite_cache_hit_rate = models.FloatField()
    veclite_avg_similarity = models.FloatField(null=True, blank=True)
    veclite_avg_sources = models.FloatField(default=0.0)

    per_query_details = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "-created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.total_runs_per_mode} queries)"
