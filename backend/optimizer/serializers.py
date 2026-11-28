"""Serializers for optimizer policy, adaptive decisions, cache stats, and logs."""

from rest_framework import serializers

from optimizer.models import OptimizationLog, OptimizerPolicy


class ResourceSnapshotSerializer(serializers.Serializer):
    """Serializer for live host CPU and memory telemetry."""

    cpu_percent = serializers.FloatField()
    ram_percent = serializers.FloatField()
    ram_used_gb = serializers.FloatField()
    ram_total_gb = serializers.FloatField()
    ram_available_gb = serializers.FloatField()
    cpu_count = serializers.IntegerField()


class OptimizerPolicySerializer(serializers.ModelSerializer):
    """Validate and serialize user-configurable adaptive Top-K & cache thresholds."""

    class Meta:
        model = OptimizerPolicy
        fields = (
            "adaptive_enabled",
            "cache_enabled",
            "normal_top_k",
            "moderate_top_k",
            "high_top_k",
            "cpu_moderate_threshold",
            "cpu_high_threshold",
            "latency_moderate_threshold_ms",
            "latency_high_threshold_ms",
            "cache_ttl_seconds",
            "last_applied_top_k",
            "updated_at",
        )
        read_only_fields = ("last_applied_top_k", "updated_at")

    def validate(self, attrs: dict) -> dict:
        cpu_mod = attrs.get(
            "cpu_moderate_threshold",
            getattr(self.instance, "cpu_moderate_threshold", 65.0),
        )
        cpu_high = attrs.get(
            "cpu_high_threshold",
            getattr(self.instance, "cpu_high_threshold", 85.0),
        )
        if cpu_mod >= cpu_high:
            raise serializers.ValidationError(
                {"cpu_high_threshold": "CPU high threshold must exceed moderate threshold."}
            )

        lat_mod = attrs.get(
            "latency_moderate_threshold_ms",
            getattr(self.instance, "latency_moderate_threshold_ms", 1500.0),
        )
        lat_high = attrs.get(
            "latency_high_threshold_ms",
            getattr(self.instance, "latency_high_threshold_ms", 3000.0),
        )
        if lat_mod >= lat_high:
            raise serializers.ValidationError(
                {"latency_high_threshold_ms": "Latency high threshold must exceed moderate threshold."}
            )

        normal_k = attrs.get("normal_top_k", getattr(self.instance, "normal_top_k", 5))
        mod_k = attrs.get("moderate_top_k", getattr(self.instance, "moderate_top_k", 3))
        high_k = attrs.get("high_top_k", getattr(self.instance, "high_top_k", 2))
        if not (1 <= high_k <= mod_k <= normal_k <= 20):
            raise serializers.ValidationError(
                {"normal_top_k": "Top-K values must satisfy 1 <= high <= moderate <= normal <= 20."}
            )
        return attrs


class OptimizationLogSerializer(serializers.ModelSerializer):
    """Serializer for adaptive Top-K decision audit logs."""

    class Meta:
        model = OptimizationLog
        fields = (
            "id",
            "previous_top_k",
            "new_top_k",
            "load_tier",
            "reason",
            "cpu_percent",
            "ram_percent",
            "recent_avg_latency_ms",
            "created_at",
        )
        read_only_fields = fields
