"""URL routing for optimizer app."""

from django.urls import path

from optimizer.views import (
    CacheInvalidateView,
    LiveResourcesView,
    OptimizerEvaluateView,
    OptimizerLogsView,
    OptimizerPolicyView,
    OptimizerStateView,
    OptimizerStatusView,
)

urlpatterns = [
    path("status/", OptimizerStatusView.as_view(), name="optimizer-status"),
    path("resources/", LiveResourcesView.as_view(), name="optimizer-resources"),
    path("state/", OptimizerStateView.as_view(), name="optimizer-state"),
    path("policy/", OptimizerPolicyView.as_view(), name="optimizer-policy"),
    path("evaluate/", OptimizerEvaluateView.as_view(), name="optimizer-evaluate"),
    path("logs/", OptimizerLogsView.as_view(), name="optimizer-logs"),
    path("cache/invalidate/", CacheInvalidateView.as_view(), name="optimizer-cache-invalidate"),
]
