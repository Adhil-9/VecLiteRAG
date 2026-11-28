"""DRF views for adaptive optimizer policy, cache invalidation, logs, and telemetry."""

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from optimizer.serializers import (
    OptimizerPolicySerializer,
    ResourceSnapshotSerializer,
)
from optimizer.services import (
    get_host_resource_snapshot,
    get_optimizer_dashboard_state,
    get_optimizer_module_status,
    get_or_create_optimizer_policy,
    invalidate_user_cache,
    list_optimization_logs,
    select_adaptive_top_k,
    update_optimizer_policy,
)


class OptimizerStatusView(APIView):
    """Return optimizer module status, thresholds, Redis health, and host resources."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(get_optimizer_module_status())


class LiveResourcesView(APIView):
    """Return real-time CPU and RAM telemetry from psutil."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        snapshot = get_host_resource_snapshot()
        serializer = ResourceSnapshotSerializer(snapshot)
        return Response(serializer.data)


class OptimizerStateView(APIView):
    """Return policy, live resources, cache hit/miss stats, and optimization logs."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(get_optimizer_dashboard_state(request.user))


class OptimizerPolicyView(APIView):
    """Retrieve or update the user's adaptive Top-K and caching thresholds."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        policy = get_or_create_optimizer_policy(request.user)
        return Response(OptimizerPolicySerializer(policy).data)

    def patch(self, request: Request) -> Response:
        policy = get_or_create_optimizer_policy(request.user)
        serializer = OptimizerPolicySerializer(
            instance=policy,
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        updated = update_optimizer_policy(request.user, serializer.validated_data)
        return Response(updated, status=status.HTTP_200_OK)


class OptimizerEvaluateView(APIView):
    """Evaluate adaptive Top-K right now against live CPU and latency telemetry."""

    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        decision = select_adaptive_top_k(request.user)
        return Response(decision, status=status.HTTP_200_OK)


class OptimizerLogsView(APIView):
    """Return optimization decision logs for the authenticated user."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(list_optimization_logs(request.user))


class CacheInvalidateView(APIView):
    """Invalidate all Redis cached RAG responses for the authenticated user."""

    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        cleared = invalidate_user_cache(request.user.id)
        return Response(
            {"detail": "Cache invalidated.", "cleared_keys": cleared},
            status=status.HTTP_200_OK,
        )
