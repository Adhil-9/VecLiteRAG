"""DRF views for analytics, latency percentiles, resource sampling, benchmarks, and health."""

from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from analytics.serializers import (
    BenchmarkRequestSerializer,
    OverviewSummarySerializer,
)
from analytics.services import (
    delete_benchmark_result,
    get_analytics_module_status,
    get_overview_metrics,
    get_performance_analytics,
    get_system_health,
    list_benchmark_results,
    list_recent_query_metrics,
    list_resource_samples,
    record_resource_sample,
    run_rag_benchmark,
)
from rag_engine.services import EmbeddingGenerationError, LLMGenerationError


class HealthCheckView(APIView):
    """Return backend API health, runtime info, and live host telemetry."""

    permission_classes = [AllowAny]

    def get(self, request: Request) -> Response:
        return Response(get_system_health())


class OverviewMetricsView(APIView):
    """Return real overview dashboard KPIs and live telemetry timeseries."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        metrics = get_overview_metrics(request.user)
        serializer = OverviewSummarySerializer(metrics)
        return Response(serializer.data)


class PerformanceAnalyticsView(APIView):
    """Return P50/P95 latency, stage breakdowns, RPS, and resource series."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        date_range = request.query_params.get("range", "7d")
        start_date = request.query_params.get("start_date")
        end_date = request.query_params.get("end_date")
        data = get_performance_analytics(
            user=request.user,
            date_range=date_range,
            start_date=start_date,
            end_date=end_date,
        )
        return Response(data)


class QueryMetricListView(APIView):
    """List recorded per-query latency and CPU/RAM telemetry."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(list_recent_query_metrics(request.user))


class ResourceSampleListCreateView(APIView):
    """List recorded psutil resource samples or force-record a fresh sample."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(list_resource_samples())

    def post(self, request: Request) -> Response:
        snapshot = record_resource_sample(min_interval_seconds=0)
        return Response(snapshot, status=status.HTTP_201_CREATED)


class BenchmarkListCreateView(APIView):
    """List user benchmarks or execute Traditional RAG vs VecLiteRAG benchmark."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(list_benchmark_results(request.user))

    def post(self, request: Request) -> Response:
        serializer = BenchmarkRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            result = run_rag_benchmark(
                user=request.user,
                queries=serializer.validated_data["queries"],
                name=serializer.validated_data.get(
                    "name", "Traditional RAG vs VecLiteRAG"
                ),
                fixed_top_k=serializer.validated_data.get("fixed_top_k", 5),
                document_ids=serializer.validated_data.get("document_ids"),
            )
            return Response(result, status=status.HTTP_201_CREATED)
        except (EmbeddingGenerationError, LLMGenerationError) as exc:
            return Response(
                {"detail": str(exc)},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )


class BenchmarkDetailView(APIView):
    """Delete a saved user-owned benchmark result."""

    permission_classes = [IsAuthenticated]

    def delete(self, request: Request, benchmark_id: str) -> Response:
        delete_benchmark_result(request.user, benchmark_id)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AnalyticsStatusView(APIView):
    """Return analytics module readiness status."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(get_analytics_module_status())
