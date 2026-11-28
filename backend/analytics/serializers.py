"""Serializers for analytics, latency percentiles, resource telemetry, and benchmarks."""

from rest_framework import serializers

from analytics.models import BenchmarkResult, QueryMetric, ResourceSample


class OverviewSummarySerializer(serializers.Serializer):
    """Serializer for overview dashboard metrics and real telemetry series."""

    total_documents = serializers.IntegerField()
    total_queries = serializers.IntegerField()
    avg_latency_ms = serializers.FloatField(allow_null=True)
    cache_hit_rate = serializers.FloatField(allow_null=True)
    active_top_k = serializers.IntegerField()
    resources = serializers.DictField()
    timeseries = serializers.ListField(child=serializers.DictField())
    resource_history = serializers.ListField(child=serializers.DictField())
    cache_breakdown = serializers.DictField()
    latest_benchmark = serializers.DictField(allow_null=True)
    data_status = serializers.CharField()


class QueryMetricSerializer(serializers.ModelSerializer):
    """Serializer for individual query telemetry rows."""

    class Meta:
        model = QueryMetric
        fields = (
            "id",
            "query_text",
            "mode",
            "top_k_used",
            "cache_hit",
            "source_count",
            "embedding_time_ms",
            "retrieval_time_ms",
            "llm_time_ms",
            "total_time_ms",
            "cpu_percent",
            "ram_percent",
            "ram_available_gb",
            "created_at",
        )
        read_only_fields = fields


class ResourceSampleSerializer(serializers.ModelSerializer):
    """Serializer for timestamped psutil resource samples."""

    class Meta:
        model = ResourceSample
        fields = (
            "id",
            "cpu_percent",
            "ram_percent",
            "ram_used_gb",
            "ram_total_gb",
            "ram_available_gb",
            "created_at",
        )
        read_only_fields = fields


class BenchmarkRequestSerializer(serializers.Serializer):
    """Validate Traditional RAG vs VecLiteRAG benchmark execution request."""

    name = serializers.CharField(
        max_length=200,
        required=False,
        default="Traditional RAG vs VecLiteRAG",
    )
    queries = serializers.ListField(
        child=serializers.CharField(min_length=1, max_length=2000),
        min_length=1,
        max_length=20,
    )
    fixed_top_k = serializers.IntegerField(min_value=1, max_value=20, required=False, default=5)
    document_ids = serializers.ListField(
        child=serializers.UUIDField(),
        required=False,
        allow_empty=True,
    )


class BenchmarkResultSerializer(serializers.ModelSerializer):
    """Serializer for saved Traditional vs VecLiteRAG benchmark runs."""

    class Meta:
        model = BenchmarkResult
        fields = (
            "id",
            "name",
            "queries_tested",
            "total_runs_per_mode",
            "fixed_top_k",
            "llm_model",
            "embedding_model",
            "traditional_avg_latency_ms",
            "traditional_p95_latency_ms",
            "traditional_avg_cpu_percent",
            "traditional_avg_ram_percent",
            "traditional_cache_hit_rate",
            "traditional_avg_similarity",
            "traditional_avg_sources",
            "veclite_avg_latency_ms",
            "veclite_p95_latency_ms",
            "veclite_avg_cpu_percent",
            "veclite_avg_ram_percent",
            "veclite_cache_hit_rate",
            "veclite_avg_similarity",
            "veclite_avg_sources",
            "per_query_details",
            "created_at",
        )
        read_only_fields = fields
