"""URL routing for analytics app."""

from django.urls import path

from analytics.views import (
    AnalyticsStatusView,
    BenchmarkDetailView,
    BenchmarkListCreateView,
    OverviewMetricsView,
    PerformanceAnalyticsView,
    QueryMetricListView,
    ResourceSampleListCreateView,
)

urlpatterns = [
    path("status/", AnalyticsStatusView.as_view(), name="analytics-status"),
    path("overview/", OverviewMetricsView.as_view(), name="analytics-overview"),
    path("summary/", PerformanceAnalyticsView.as_view(), name="analytics-summary"),
    path("metrics/", QueryMetricListView.as_view(), name="analytics-metrics"),
    path("resources/", ResourceSampleListCreateView.as_view(), name="analytics-resources"),
    path("benchmarks/", BenchmarkListCreateView.as_view(), name="analytics-benchmarks"),
    path(
        "benchmarks/<uuid:benchmark_id>/",
        BenchmarkDetailView.as_view(),
        name="analytics-benchmark-detail",
    ),
]
