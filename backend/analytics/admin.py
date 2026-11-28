"""Admin registrations for query metrics and host resource samples."""

from django.contrib import admin

from analytics.models import BenchmarkResult, QueryMetric, ResourceSample


@admin.register(QueryMetric)
class QueryMetricAdmin(admin.ModelAdmin):
    """Admin configuration for per-query latency and resource telemetry."""

    list_display = (
        "user",
        "mode",
        "top_k_used",
        "cache_hit",
        "embedding_time_ms",
        "retrieval_time_ms",
        "llm_time_ms",
        "total_time_ms",
        "cpu_percent",
        "created_at",
    )
    list_filter = ("mode", "cache_hit")


@admin.register(ResourceSample)
class ResourceSampleAdmin(admin.ModelAdmin):
    """Admin configuration for psutil CPU/RAM samples."""

    list_display = ("cpu_percent", "ram_percent", "ram_used_gb", "ram_available_gb", "created_at")


@admin.register(BenchmarkResult)
class BenchmarkResultAdmin(admin.ModelAdmin):
    """Admin configuration for Traditional vs VecLiteRAG benchmark runs."""

    list_display = (
        "name",
        "user",
        "total_runs_per_mode",
        "traditional_avg_latency_ms",
        "veclite_avg_latency_ms",
        "veclite_cache_hit_rate",
        "created_at",
    )
