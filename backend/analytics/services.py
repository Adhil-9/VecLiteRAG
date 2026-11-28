"""Business logic for system health, latency percentiles, resource monitoring, and overview telemetry."""

from collections import defaultdict
from datetime import datetime, timedelta, timezone
import math
import platform
import time
from typing import Any
import django
from django.db import connection
from django.db.models import Avg
from django.shortcuts import get_object_or_404
from django.utils.dateparse import parse_date
from rest_framework.exceptions import ValidationError

from analytics.models import BenchmarkResult, QueryMetric, ResourceSample
from analytics.serializers import (
    BenchmarkResultSerializer,
    QueryMetricSerializer,
    ResourceSampleSerializer,
)
from config.responses import build_module_status
from documents.models import Document
from optimizer.services import (
    get_cached_rag_response,
    get_host_resource_snapshot,
    get_or_create_optimizer_policy,
    invalidate_user_cache,
    select_adaptive_top_k,
    set_cached_rag_response,
)
from rag_engine.services import execute_rag_query, get_or_create_rag_config


def calculate_percentile(values: list[float], percentile: float) -> float | None:
    """Compute exact linear-interpolated percentile (e.g., P50, P95) over numeric values."""
    if not values:
        return None
    ordered = sorted(values)
    if len(ordered) == 1:
        return round(ordered[0], 2)
    rank = (percentile / 100.0) * (len(ordered) - 1)
    lower_idx = math.floor(rank)
    upper_idx = math.ceil(rank)
    if lower_idx == upper_idx:
        return round(ordered[lower_idx], 2)
    fraction = rank - lower_idx
    interpolated = ordered[lower_idx] + fraction * (
        ordered[upper_idx] - ordered[lower_idx]
    )
    return round(interpolated, 2)


def record_resource_sample(min_interval_seconds: int = 5) -> dict[str, Any]:
    """Sample live host CPU/RAM via psutil and persist if interval elapsed."""
    snapshot = get_host_resource_snapshot()
    now = datetime.now(timezone.utc)

    should_insert = True
    if min_interval_seconds > 0:
        latest = ResourceSample.objects.order_by("-created_at").first()
        if latest and (now - latest.created_at).total_seconds() < min_interval_seconds:
            should_insert = False

    if should_insert:
        ResourceSample.objects.create(
            cpu_percent=snapshot["cpu_percent"],
            ram_percent=snapshot["ram_percent"],
            ram_used_gb=snapshot["ram_used_gb"],
            ram_total_gb=snapshot["ram_total_gb"],
            ram_available_gb=snapshot["ram_available_gb"],
        )
    return snapshot


def record_query_metric(
    user: Any,
    query_text: str,
    mode: str,
    top_k_used: int,
    cache_hit: bool,
    source_count: int,
    embedding_time_ms: float,
    retrieval_time_ms: float,
    llm_time_ms: float,
    total_time_ms: float,
    snapshot: dict[str, Any] | None = None,
) -> QueryMetric:
    """Persist per-query latency breakdown and live CPU/RAM utilization."""
    resources = snapshot or get_host_resource_snapshot()
    return QueryMetric.objects.create(
        user=user,
        query_text=query_text,
        mode=mode,
        top_k_used=top_k_used,
        cache_hit=cache_hit,
        source_count=source_count,
        embedding_time_ms=round(float(embedding_time_ms), 2),
        retrieval_time_ms=round(float(retrieval_time_ms), 2),
        llm_time_ms=round(float(llm_time_ms), 2),
        total_time_ms=round(float(total_time_ms), 2),
        cpu_percent=float(resources.get("cpu_percent", 0.0)),
        ram_percent=float(resources.get("ram_percent", 0.0)),
        ram_available_gb=float(resources.get("ram_available_gb", 0.0)),
    )


def _resolve_date_window(
    date_range: str,
    start_date_str: str | None,
    end_date_str: str | None,
) -> tuple[datetime | None, datetime | None]:
    """Resolve optional date filter window for analytics queries."""
    now = datetime.now(timezone.utc)
    if start_date_str or end_date_str:
        start_dt = None
        end_dt = None
        if start_date_str:
            parsed_start = parse_date(start_date_str)
            if parsed_start:
                start_dt = datetime.combine(
                    parsed_start, datetime.min.time(), tzinfo=timezone.utc
                )
        if end_date_str:
            parsed_end = parse_date(end_date_str)
            if parsed_end:
                end_dt = datetime.combine(
                    parsed_end, datetime.max.time(), tzinfo=timezone.utc
                )
        return start_dt, end_dt

    range_map = {
        "1h": timedelta(hours=1),
        "24h": timedelta(hours=24),
        "7d": timedelta(days=7),
        "30d": timedelta(days=30),
    }
    delta = range_map.get(date_range)
    if delta is None:
        return None, None
    return now - delta, now


def get_performance_analytics(
    user: Any,
    date_range: str = "7d",
    start_date: str | None = None,
    end_date: str | None = None,
) -> dict[str, Any]:
    """Compute real latency percentiles (P50/P95), stage averages, RPS, and timeseries."""
    start_dt, end_dt = _resolve_date_window(date_range, start_date, end_date)
    current_resources = record_resource_sample(min_interval_seconds=5)

    metrics_qs = QueryMetric.objects.filter(user=user)
    samples_qs = ResourceSample.objects.all()

    if start_dt is not None:
        metrics_qs = metrics_qs.filter(created_at__gte=start_dt)
        samples_qs = samples_qs.filter(created_at__gte=start_dt)
    if end_dt is not None:
        metrics_qs = metrics_qs.filter(created_at__lte=end_dt)
        samples_qs = samples_qs.filter(created_at__lte=end_dt)

    metrics = list(metrics_qs.order_by("created_at"))
    total_queries = len(metrics)

    total_latencies = [m.total_time_ms for m in metrics]
    retrieval_latencies = [m.retrieval_time_ms for m in metrics]
    llm_latencies = [m.llm_time_ms for m in metrics]
    embedding_latencies = [m.embedding_time_ms for m in metrics]

    cache_hits = sum(1 for m in metrics if m.cache_hit)
    cache_misses = total_queries - cache_hits
    cache_hit_rate = (
        round((cache_hits / total_queries) * 100.0, 1) if total_queries > 0 else None
    )

    if total_queries >= 2:
        span_seconds = max(
            1.0, (metrics[-1].created_at - metrics[0].created_at).total_seconds()
        )
        requests_per_second = round(total_queries / span_seconds, 3)
    elif total_queries == 1:
        requests_per_second = round(
            1000.0 / max(1.0, metrics[0].total_time_ms), 3
        )
    else:
        requests_per_second = 0.0

    resource_samples = list(samples_qs.order_by("-created_at")[:60])
    resource_samples.reverse()

    avg_cpu = (
        round(sum(s.cpu_percent for s in resource_samples) / len(resource_samples), 1)
        if resource_samples
        else current_resources["cpu_percent"]
    )
    avg_ram = (
        round(sum(s.ram_percent for s in resource_samples) / len(resource_samples), 1)
        if resource_samples
        else current_resources["ram_percent"]
    )

    latency_series = [
        {
            "label": m.created_at.strftime("%H:%M:%S"),
            "timestamp": m.created_at.isoformat(),
            "total_time_ms": m.total_time_ms,
            "embedding_time_ms": m.embedding_time_ms,
            "retrieval_time_ms": m.retrieval_time_ms,
            "llm_time_ms": m.llm_time_ms,
            "top_k_used": m.top_k_used,
            "cache_hit": m.cache_hit,
            "cpu_percent": m.cpu_percent,
            "ram_percent": m.ram_percent,
        }
        for m in metrics[-50:]
    ]

    resource_series = [
        {
            "label": s.created_at.strftime("%H:%M:%S"),
            "timestamp": s.created_at.isoformat(),
            "cpu_percent": s.cpu_percent,
            "ram_percent": s.ram_percent,
            "ram_available_gb": s.ram_available_gb,
        }
        for s in resource_samples
    ]

    bucket_fmt = "%H:%M" if date_range in ("1h", "24h") else "%Y-%m-%d"
    volume_buckets: dict[str, dict[str, Any]] = defaultdict(
        lambda: {"label": "", "total": 0, "hits": 0, "misses": 0}
    )
    for m in metrics:
        key = m.created_at.strftime(bucket_fmt)
        bucket = volume_buckets[key]
        bucket["label"] = key
        bucket["total"] += 1
        if m.cache_hit:
            bucket["hits"] += 1
        else:
            bucket["misses"] += 1
    volume_series = list(volume_buckets.values())

    return {
        "range": date_range,
        "summary": {
            "total_queries": total_queries,
            "cache_hits": cache_hits,
            "cache_misses": cache_misses,
            "cache_hit_rate": cache_hit_rate,
            "avg_latency_ms": (
                round(sum(total_latencies) / total_queries, 2)
                if total_queries > 0
                else None
            ),
            "p50_latency_ms": calculate_percentile(total_latencies, 50),
            "p95_latency_ms": calculate_percentile(total_latencies, 95),
            "avg_embedding_ms": (
                round(sum(embedding_latencies) / total_queries, 2)
                if total_queries > 0
                else None
            ),
            "avg_retrieval_ms": (
                round(sum(retrieval_latencies) / total_queries, 2)
                if total_queries > 0
                else None
            ),
            "avg_llm_ms": (
                round(sum(llm_latencies) / total_queries, 2)
                if total_queries > 0
                else None
            ),
            "requests_per_second": requests_per_second,
            "avg_cpu_percent": avg_cpu,
            "avg_ram_percent": avg_ram,
        },
        "current_resources": current_resources,
        "latency_series": latency_series,
        "resource_series": resource_series,
        "volume_series": volume_series,
    }


def _check_pgvector_enabled() -> bool:
    """Return True if running on PostgreSQL and the pgvector extension is installed."""
    if connection.vendor != "postgresql":
        return False
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT 1 FROM pg_extension WHERE extname = 'vector';"
            )
            return cursor.fetchone() is not None
    except Exception:
        return False


def get_system_health() -> dict[str, Any]:
    """Check backend service health, database connectivity, and runtime metadata."""
    db_connected = False
    db_engine = connection.vendor
    try:
        connection.ensure_connection()
        db_connected = True
    except Exception:
        db_connected = False

    return {
        "status": "healthy" if db_connected else "degraded",
        "service": "VecLiteRAG Backend API",
        "phase": "Phase 7 - Latency & Resource Monitoring",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "runtime": {
            "python_version": platform.python_version(),
            "django_version": django.get_version(),
            "database_engine": db_engine,
            "database_connected": db_connected,
            "pgvector_enabled": _check_pgvector_enabled() if db_connected else False,
        },
        "modules": [
            "accounts",
            "documents",
            "rag_engine",
            "optimizer",
            "analytics",
            "chat",
        ],
        "resources": get_host_resource_snapshot(),
    }


def get_overview_metrics(user: Any) -> dict[str, Any]:
    """Return actual overview KPIs and real telemetry timeseries for the user."""
    policy = get_or_create_optimizer_policy(user)
    resources = record_resource_sample(min_interval_seconds=5)
    total_documents = Document.objects.filter(user=user).count()

    user_metrics = QueryMetric.objects.filter(user=user)
    total_queries = user_metrics.count()
    avg_latency_raw = user_metrics.aggregate(avg=Avg("total_time_ms"))["avg"]
    avg_latency_ms = round(float(avg_latency_raw), 2) if avg_latency_raw is not None else None

    cache_hits = user_metrics.filter(cache_hit=True).count()
    cache_misses = total_queries - cache_hits
    cache_hit_rate = (
        round((cache_hits / total_queries) * 100.0, 1)
        if total_queries > 0
        else None
    )

    recent_queries = list(user_metrics.order_by("-created_at")[:20])
    recent_queries.reverse()
    timeseries = [
        {
            "label": m.created_at.strftime("%H:%M:%S"),
            "total_time_ms": m.total_time_ms,
            "retrieval_time_ms": m.retrieval_time_ms,
            "llm_time_ms": m.llm_time_ms,
            "cache_hit": m.cache_hit,
            "top_k_used": m.top_k_used,
        }
        for m in recent_queries
    ]

    recent_samples = list(ResourceSample.objects.order_by("-created_at")[:20])
    recent_samples.reverse()
    resource_history = [
        {
            "label": s.created_at.strftime("%H:%M:%S"),
            "cpu_percent": s.cpu_percent,
            "ram_percent": s.ram_percent,
            "ram_available_gb": s.ram_available_gb,
        }
        for s in recent_samples
    ]

    latest_benchmark_obj = BenchmarkResult.objects.filter(user=user).first()
    latest_benchmark = (
        BenchmarkResultSerializer(latest_benchmark_obj).data
        if latest_benchmark_obj
        else None
    )

    return {
        "total_documents": total_documents,
        "total_queries": total_queries,
        "avg_latency_ms": avg_latency_ms,
        "cache_hit_rate": cache_hit_rate,
        "active_top_k": policy.last_applied_top_k,
        "resources": resources,
        "timeseries": timeseries,
        "resource_history": resource_history,
        "cache_breakdown": {
            "hits": cache_hits,
            "misses": cache_misses,
        },
        "latest_benchmark": latest_benchmark,
        "data_status": (
            "queries_active"
            if total_queries > 0
            else "documents_active"
            if total_documents > 0
            else "awaiting_pipeline_data"
        ),
    }


def _mean_similarity(sources: list[dict[str, Any]]) -> float | None:
    scores = [
        float(src["similarity_score"])
        for src in sources
        if src.get("similarity_score") is not None
    ]
    if not scores:
        return None
    return round(sum(scores) / len(scores), 4)


def run_rag_benchmark(
    user: Any,
    queries: list[str],
    name: str = "Traditional RAG vs VecLiteRAG",
    fixed_top_k: int = 5,
    document_ids: list[Any] | None = None,
) -> dict[str, Any]:
    """Execute an actual comparative benchmark between Traditional RAG and VecLiteRAG."""
    cleaned_queries = [q.strip() for q in queries if q.strip()]
    if not cleaned_queries:
        raise ValidationError({"queries": "Provide at least one non-empty query."})

    has_indexed = Document.objects.filter(
        user=user, status=Document.STATUS_INDEXED
    ).exists()
    if not has_indexed:
        raise ValidationError(
            {
                "detail": "Upload and index at least one PDF document before running a benchmark."
            }
        )

    rag_config = get_or_create_rag_config(user)
    policy = get_or_create_optimizer_policy(user)

    # Pass 1: Traditional RAG (Fixed Top-K, no caching, no adaptive optimization)
    trad_runs: list[dict[str, Any]] = []
    for query in cleaned_queries:
        rag_res = execute_rag_query(
            user=user,
            query=query,
            top_k=fixed_top_k,
            document_ids=document_ids,
            include_answer=True,
        )
        timings = rag_res["timings"]
        resources = get_host_resource_snapshot()
        sources = rag_res["sources"]
        similarity = _mean_similarity(sources)

        record_query_metric(
            user=user,
            query_text=query,
            mode=QueryMetric.MODE_TRADITIONAL,
            top_k_used=fixed_top_k,
            cache_hit=False,
            source_count=len(sources),
            embedding_time_ms=timings["embedding_time_ms"],
            retrieval_time_ms=timings["retrieval_time_ms"],
            llm_time_ms=timings["llm_time_ms"],
            total_time_ms=timings["total_time_ms"],
            snapshot=resources,
        )
        trad_runs.append(
            {
                "query": query,
                "latency_ms": timings["total_time_ms"],
                "cpu_percent": resources["cpu_percent"],
                "ram_percent": resources["ram_percent"],
                "cache_hit": False,
                "top_k": fixed_top_k,
                "source_count": len(sources),
                "avg_similarity": similarity,
            }
        )

    # Pass 2: VecLiteRAG (Adaptive Top-K + Redis caching + psutil monitoring)
    invalidate_user_cache(user.id)
    prev_adaptive = policy.adaptive_enabled
    prev_cache = policy.cache_enabled
    if not (prev_adaptive and prev_cache):
        policy.adaptive_enabled = True
        policy.cache_enabled = True
        policy.save(update_fields=["adaptive_enabled", "cache_enabled", "updated_at"])

    veclite_runs: list[dict[str, Any]] = []
    try:
        for query in cleaned_queries:
            decision = select_adaptive_top_k(user=user)
            adaptive_k = decision["top_k"]

            cache_start = time.perf_counter()
            cached = get_cached_rag_response(
                user=user,
                query=query,
                top_k=adaptive_k,
                document_ids=document_ids,
                llm_model=rag_config.llm_model,
                embed_model=rag_config.embedding_model,
            )

            if cached is not None:
                cache_hit = True
                sources = cached.get("sources", [])
                timings = {
                    "embedding_time_ms": 0.0,
                    "retrieval_time_ms": 0.0,
                    "llm_time_ms": 0.0,
                    "total_time_ms": round(
                        (time.perf_counter() - cache_start) * 1000.0, 2
                    ),
                }
            else:
                cache_hit = False
                rag_res = execute_rag_query(
                    user=user,
                    query=query,
                    top_k=adaptive_k,
                    document_ids=document_ids,
                    include_answer=True,
                )
                sources = rag_res["sources"]
                timings = rag_res["timings"]
                if sources:
                    set_cached_rag_response(
                        user=user,
                        query=query,
                        top_k=adaptive_k,
                        document_ids=document_ids,
                        llm_model=rag_res["llm_model"],
                        embed_model=rag_config.embedding_model,
                        payload={
                            "answer": rag_res["answer"] or "",
                            "sources": sources,
                            "llm_model": rag_res["llm_model"],
                        },
                    )

            resources = get_host_resource_snapshot()
            similarity = _mean_similarity(sources)
            record_query_metric(
                user=user,
                query_text=query,
                mode=QueryMetric.MODE_VECLITERAG,
                top_k_used=adaptive_k,
                cache_hit=cache_hit,
                source_count=len(sources),
                embedding_time_ms=timings["embedding_time_ms"],
                retrieval_time_ms=timings["retrieval_time_ms"],
                llm_time_ms=timings["llm_time_ms"],
                total_time_ms=timings["total_time_ms"],
                snapshot=resources,
            )
            veclite_runs.append(
                {
                    "query": query,
                    "latency_ms": timings["total_time_ms"],
                    "cpu_percent": resources["cpu_percent"],
                    "ram_percent": resources["ram_percent"],
                    "cache_hit": cache_hit,
                    "top_k": adaptive_k,
                    "source_count": len(sources),
                    "avg_similarity": similarity,
                }
            )
    finally:
        if policy.adaptive_enabled != prev_adaptive or policy.cache_enabled != prev_cache:
            policy.adaptive_enabled = prev_adaptive
            policy.cache_enabled = prev_cache
            policy.save(update_fields=["adaptive_enabled", "cache_enabled", "updated_at"])

    def _summarize(runs: list[dict[str, Any]]) -> dict[str, Any]:
        latencies = [r["latency_ms"] for r in runs]
        sims = [r["avg_similarity"] for r in runs if r["avg_similarity"] is not None]
        hits = sum(1 for r in runs if r["cache_hit"])
        return {
            "avg_latency_ms": round(sum(latencies) / len(runs), 2),
            "p95_latency_ms": calculate_percentile(latencies, 95) or 0.0,
            "avg_cpu_percent": round(sum(r["cpu_percent"] for r in runs) / len(runs), 1),
            "avg_ram_percent": round(sum(r["ram_percent"] for r in runs) / len(runs), 1),
            "cache_hit_rate": round((hits / len(runs)) * 100.0, 1),
            "avg_similarity": round(sum(sims) / len(sims), 4) if sims else None,
            "avg_sources": round(sum(r["source_count"] for r in runs) / len(runs), 2),
        }

    trad_summary = _summarize(trad_runs)
    veclite_summary = _summarize(veclite_runs)

    per_query_details = [
        {
            "index": idx + 1,
            "query": cleaned_queries[idx],
            "traditional": trad_runs[idx],
            "vecliterag": veclite_runs[idx],
        }
        for idx in range(len(cleaned_queries))
    ]

    result = BenchmarkResult.objects.create(
        user=user,
        name=name.strip() or "Traditional RAG vs VecLiteRAG",
        queries_tested=cleaned_queries,
        total_runs_per_mode=len(cleaned_queries),
        fixed_top_k=fixed_top_k,
        llm_model=rag_config.llm_model,
        embedding_model=rag_config.embedding_model,
        traditional_avg_latency_ms=trad_summary["avg_latency_ms"],
        traditional_p95_latency_ms=trad_summary["p95_latency_ms"],
        traditional_avg_cpu_percent=trad_summary["avg_cpu_percent"],
        traditional_avg_ram_percent=trad_summary["avg_ram_percent"],
        traditional_cache_hit_rate=trad_summary["cache_hit_rate"],
        traditional_avg_similarity=trad_summary["avg_similarity"],
        traditional_avg_sources=trad_summary["avg_sources"],
        veclite_avg_latency_ms=veclite_summary["avg_latency_ms"],
        veclite_p95_latency_ms=veclite_summary["p95_latency_ms"],
        veclite_avg_cpu_percent=veclite_summary["avg_cpu_percent"],
        veclite_avg_ram_percent=veclite_summary["avg_ram_percent"],
        veclite_cache_hit_rate=veclite_summary["cache_hit_rate"],
        veclite_avg_similarity=veclite_summary["avg_similarity"],
        veclite_avg_sources=veclite_summary["avg_sources"],
        per_query_details=per_query_details,
    )
    return BenchmarkResultSerializer(result).data


def list_benchmark_results(user: Any, limit: int = 20) -> list[dict[str, Any]]:
    """List saved Traditional vs VecLiteRAG benchmark runs for the user."""
    qs = BenchmarkResult.objects.filter(user=user).order_by("-created_at")[:limit]
    return BenchmarkResultSerializer(qs, many=True).data


def delete_benchmark_result(user: Any, benchmark_id: Any) -> None:
    """Delete a user-owned benchmark result."""
    record = get_object_or_404(BenchmarkResult, id=benchmark_id, user=user)
    record.delete()


def list_recent_query_metrics(user: Any, limit: int = 50) -> list[dict[str, Any]]:
    """Return recent QueryMetric entries for the authenticated user."""
    qs = QueryMetric.objects.filter(user=user).order_by("-created_at")[:limit]
    return QueryMetricSerializer(qs, many=True).data


def list_resource_samples(limit: int = 50) -> list[dict[str, Any]]:
    """Return recent host ResourceSample rows."""
    qs = ResourceSample.objects.order_by("-created_at")[:limit]
    return ResourceSampleSerializer(qs, many=True).data


def get_analytics_module_status() -> dict[str, Any]:
    """Return readiness status for the analytics module."""
    return build_module_status(
        module="analytics",
        phase=7,
        summary="Per-query latency monitoring (embedding, retrieval, LLM, total), P50/P95 percentiles, and psutil resource sampling active.",
        capabilities=[
            "QueryMetric per-stage latency persistence",
            "P50 & P95 latency and RPS calculation",
            "psutil CPU, RAM & available memory sampling",
            "Traditional vs VecLiteRAG benchmark suite (Phase 9)",
        ],
        status="healthy",
    )
