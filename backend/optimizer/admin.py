"""Admin registrations for optimizer policy and optimization logs."""

from django.contrib import admin

from optimizer.models import OptimizationLog, OptimizerPolicy


@admin.register(OptimizerPolicy)
class OptimizerPolicyAdmin(admin.ModelAdmin):
    """Admin configuration for optimizer policies."""

    list_display = (
        "user",
        "adaptive_enabled",
        "cache_enabled",
        "normal_top_k",
        "moderate_top_k",
        "high_top_k",
        "last_applied_top_k",
        "updated_at",
    )


@admin.register(OptimizationLog)
class OptimizationLogAdmin(admin.ModelAdmin):
    """Admin configuration for adaptive optimization decision logs."""

    list_display = (
        "user",
        "previous_top_k",
        "new_top_k",
        "load_tier",
        "cpu_percent",
        "ram_percent",
        "recent_avg_latency_ms",
        "created_at",
    )
    list_filter = ("load_tier",)
