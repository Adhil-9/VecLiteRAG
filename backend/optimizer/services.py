"""Business logic for adaptive Top-K, Redis query caching, and resource telemetry."""

import hashlib
import json
from typing import Any
import psutil
import redis
from django.conf import settings
from django.db.models import Avg

from config.responses import build_module_status
from optimizer.models import OptimizationLog, OptimizerPolicy
from optimizer.serializers import OptimizationLogSerializer, OptimizerPolicySerializer


def get_host_resource_snapshot() -> dict[str, Any]:
    """Read live CPU and memory metrics from the host using psutil."""
    memory = psutil.virtual_memory()
    bytes_per_gb = 1024**3
    return {
        "cpu_percent": round(psutil.cpu_percent(interval=0.1), 1),
        "ram_percent": round(memory.percent, 1),
        "ram_used_gb": round(memory.used / bytes_per_gb, 2),
        "ram_total_gb": round(memory.total / bytes_per_gb, 2),
        "ram_available_gb": round(memory.available / bytes_per_gb, 2),
        "cpu_count": psutil.cpu_count(logical=True) or 1,
    }


def get_optimizer_configuration() -> dict[str, Any]:
    """Return configured rule-based adaptive Top-K thresholds from settings."""
    return dict(getattr(settings, "VECLITERAG_OPTIMIZER", {}))


def get_or_create_optimizer_policy(user: Any) -> OptimizerPolicy:
    """Fetch or initialize per-user adaptive optimizer policy from defaults."""
    defaults = get_optimizer_configuration()
    policy, _ = OptimizerPolicy.objects.get_or_create(
        user=user,
        defaults={
            "normal_top_k": defaults.get("DEFAULT_TOP_K", 5),
            "moderate_top_k": defaults.get("MODERATE_LOAD_TOP_K", 3),
            "high_top_k": defaults.get("HIGH_LOAD_TOP_K", 2),
            "cpu_moderate_threshold": defaults.get("CPU_MODERATE_THRESHOLD", 65.0),
            "cpu_high_threshold": defaults.get("CPU_HIGH_THRESHOLD", 85.0),
            "latency_moderate_threshold_ms": defaults.get(
                "LATENCY_MODERATE_THRESHOLD_MS", 1500.0
            ),
            "latency_high_threshold_ms": defaults.get(
                "LATENCY_HIGH_THRESHOLD_MS", 3000.0
            ),
            "cache_ttl_seconds": defaults.get("CACHE_TTL_SECONDS", 3600),
            "last_applied_top_k": defaults.get("DEFAULT_TOP_K", 5),
        },
    )
    return policy


def update_optimizer_policy(user: Any, validated_data: dict[str, Any]) -> dict[str, Any]:
    """Persist updates to the user's adaptive optimizer policy."""
    policy = get_or_create_optimizer_policy(user)
    for field, value in validated_data.items():
        setattr(policy, field, value)
    policy.save()
    return OptimizerPolicySerializer(policy).data


def get_redis_client() -> redis.Redis:
    """Create a short-timeout Redis client from REDIS_URL."""
    redis_url = getattr(settings, "REDIS_URL", "redis://localhost:6379/0")
    return redis.Redis.from_url(
        redis_url,
        decode_responses=True,
        socket_connect_timeout=1.0,
        socket_timeout=1.0,
    )


def check_redis_health() -> dict[str, Any]:
    """Verify whether the Redis cache server is reachable."""
    redis_url = getattr(settings, "REDIS_URL", "redis://localhost:6379/0")
    try:
        client = get_redis_client()
        client.ping()
        return {"connected": True, "url": redis_url, "error": None}
    except redis.RedisError as exc:
        return {"connected": False, "url": redis_url, "error": str(exc)}


def _doc_epoch_key(user_id: Any) -> str:
    return f"vecliterag:doc_epoch:{user_id}"


def _user_keys_set(user_id: Any) -> str:
    return f"vecliterag:user_keys:{user_id}"


def _user_stats_key(user_id: Any, metric: str) -> str:
    return f"vecliterag:stats:{user_id}:{metric}"


def _get_doc_epoch(client: redis.Redis, user_id: Any) -> int:
    epoch = client.get(_doc_epoch_key(user_id))
    if epoch is None:
        client.set(_doc_epoch_key(user_id), "1")
        return 1
    return int(epoch)


def build_query_cache_key(
    user_id: Any,
    doc_epoch: int,
    query: str,
    top_k: int,
    document_ids: list[Any] | None,
    llm_model: str,
    embed_model: str,
) -> str:
    """Build deterministic SHA-256 Redis cache key scoped to user and document epoch."""
    normalized_query = " ".join(query.strip().lower().split())
    sorted_docs = sorted(str(d) for d in (document_ids or []))
    raw_fingerprint = json.dumps(
        {
            "query": normalized_query,
            "top_k": top_k,
            "docs": sorted_docs,
            "llm": llm_model,
            "embed": embed_model,
        },
        sort_keys=True,
    )
    digest = hashlib.sha256(raw_fingerprint.encode("utf-8")).hexdigest()
    return f"vecliterag:rag:u{user_id}:e{doc_epoch}:{digest}"


def get_cached_rag_response(
    user: Any,
    query: str,
    top_k: int,
    document_ids: list[Any] | None,
    llm_model: str,
    embed_model: str,
) -> dict[str, Any] | None:
    """Look up a cached RAG answer in Redis and record hit/miss counters."""
    policy = get_or_create_optimizer_policy(user)
    if not policy.cache_enabled:
        return None

    try:
        client = get_redis_client()
        epoch = _get_doc_epoch(client, user.id)
        cache_key = build_query_cache_key(
            user_id=user.id,
            doc_epoch=epoch,
            query=query,
            top_k=top_k,
            document_ids=document_ids,
            llm_model=llm_model,
            embed_model=embed_model,
        )
        raw_payload = client.get(cache_key)
        if raw_payload:
            client.incr(_user_stats_key(user.id, "hits"))
            return json.loads(raw_payload)
        client.incr(_user_stats_key(user.id, "misses"))
        return None
    except (redis.RedisError, json.JSONDecodeError):
        return None


def set_cached_rag_response(
    user: Any,
    query: str,
    top_k: int,
    document_ids: list[Any] | None,
    llm_model: str,
    embed_model: str,
    payload: dict[str, Any],
) -> bool:
    """Cache a RAG query payload in Redis with configured TTL expiration."""
    policy = get_or_create_optimizer_policy(user)
    if not policy.cache_enabled:
        return False

    try:
        client = get_redis_client()
        epoch = _get_doc_epoch(client, user.id)
        cache_key = build_query_cache_key(
            user_id=user.id,
            doc_epoch=epoch,
            query=query,
            top_k=top_k,
            document_ids=document_ids,
            llm_model=llm_model,
            embed_model=embed_model,
        )
        ttl = max(60, int(policy.cache_ttl_seconds))
        client.setex(cache_key, ttl, json.dumps(payload))
        client.sadd(_user_keys_set(user.id), cache_key)
        client.expire(_user_keys_set(user.id), ttl)
        return True
    except redis.RedisError:
        return False


def invalidate_user_cache(user_id: Any) -> int:
    """Invalidate all cached RAG responses for a user when documents change."""
    try:
        client = get_redis_client()
        client.incr(_doc_epoch_key(user_id))
        keys_set = _user_keys_set(user_id)
        cached_keys = list(client.smembers(keys_set))
        removed = 0
        if cached_keys:
            removed = int(client.delete(*cached_keys))
        client.delete(keys_set)
        return removed
    except redis.RedisError:
        return 0


def get_recent_avg_latency_ms(user: Any, window: int = 10) -> float | None:
    """Return average response latency across recent non-cached assistant queries."""
    from chat.models import ChatMessage

    recent = (
        ChatMessage.objects.filter(
            conversation__user=user,
            role=ChatMessage.ROLE_ASSISTANT,
            cache_hit=False,
            response_latency_ms__isnull=False,
        )
        .order_by("-created_at")[:window]
    )
    values = [msg.response_latency_ms for msg in recent if msg.response_latency_ms is not None]
    if not values:
        return None
    return round(sum(values) / len(values), 2)


def select_adaptive_top_k(
    user: Any,
    requested_top_k: int | None = None,
    resources: dict[str, Any] | None = None,
    recent_avg_latency_ms: float | None = None,
) -> dict[str, Any]:
    """Determine Top-K using rule-based CPU/latency thresholds and log changes."""
    policy = get_or_create_optimizer_policy(user)
    snapshot = resources or get_host_resource_snapshot()
    cpu_percent = float(snapshot["cpu_percent"])
    ram_percent = float(snapshot["ram_percent"])
    avg_latency = (
        recent_avg_latency_ms
        if recent_avg_latency_ms is not None
        else get_recent_avg_latency_ms(user)
    )

    previous_top_k = policy.last_applied_top_k

    if requested_top_k is not None:
        new_top_k = requested_top_k
        load_tier = OptimizationLog.TIER_FIXED
        reason = f"Manual Top-K={requested_top_k} specified for query."
    elif not policy.adaptive_enabled:
        new_top_k = policy.normal_top_k
        load_tier = OptimizationLog.TIER_FIXED
        reason = "Adaptive optimization disabled; using fixed normal Top-K."
    elif cpu_percent >= policy.cpu_high_threshold or (
        avg_latency is not None and avg_latency >= policy.latency_high_threshold_ms
    ):
        new_top_k = policy.high_top_k
        load_tier = OptimizationLog.TIER_HIGH
        triggers: list[str] = []
        if cpu_percent >= policy.cpu_high_threshold:
            triggers.append(f"CPU {cpu_percent:.1f}% >= {policy.cpu_high_threshold:.1f}%")
        if avg_latency is not None and avg_latency >= policy.latency_high_threshold_ms:
            triggers.append(
                f"Avg latency {avg_latency:.1f} ms >= {policy.latency_high_threshold_ms:.1f} ms"
            )
        reason = f"High load detected ({'; '.join(triggers)}): reduced Top-K to {new_top_k}."
    elif cpu_percent >= policy.cpu_moderate_threshold or (
        avg_latency is not None and avg_latency >= policy.latency_moderate_threshold_ms
    ):
        new_top_k = policy.moderate_top_k
        load_tier = OptimizationLog.TIER_MODERATE
        triggers = []
        if cpu_percent >= policy.cpu_moderate_threshold:
            triggers.append(f"CPU {cpu_percent:.1f}% >= {policy.cpu_moderate_threshold:.1f}%")
        if avg_latency is not None and avg_latency >= policy.latency_moderate_threshold_ms:
            triggers.append(
                f"Avg latency {avg_latency:.1f} ms >= {policy.latency_moderate_threshold_ms:.1f} ms"
            )
        reason = f"Moderate load detected ({'; '.join(triggers)}): adjusted Top-K to {new_top_k}."
    else:
        new_top_k = policy.normal_top_k
        load_tier = OptimizationLog.TIER_NORMAL
        reason = (
            f"Normal load (CPU {cpu_percent:.1f}%"
            + (f", avg latency {avg_latency:.1f} ms" if avg_latency is not None else "")
            + f"): using standard Top-K={new_top_k}."
        )

    should_log = (
        new_top_k != previous_top_k
        or not OptimizationLog.objects.filter(user=user).exists()
    )
    if should_log:
        OptimizationLog.objects.create(
            user=user,
            previous_top_k=previous_top_k,
            new_top_k=new_top_k,
            load_tier=load_tier,
            reason=reason,
            cpu_percent=cpu_percent,
            ram_percent=ram_percent,
            recent_avg_latency_ms=avg_latency,
        )
    if policy.last_applied_top_k != new_top_k:
        policy.last_applied_top_k = new_top_k
        policy.save(update_fields=["last_applied_top_k", "updated_at"])

    return {
        "top_k": new_top_k,
        "previous_top_k": previous_top_k,
        "load_tier": load_tier,
        "reason": reason,
        "cpu_percent": cpu_percent,
        "ram_percent": ram_percent,
        "ram_available_gb": float(snapshot.get("ram_available_gb", 0.0)),
        "recent_avg_latency_ms": avg_latency,
        "changed": new_top_k != previous_top_k,
    }


def get_cache_statistics(user: Any) -> dict[str, Any]:
    """Return Redis connectivity, cached entry count, and real hit/miss counters."""
    from chat.models import ChatMessage

    redis_health = check_redis_health()
    redis_hits = 0
    redis_misses = 0
    cached_entries = 0

    if redis_health["connected"]:
        try:
            client = get_redis_client()
            redis_hits = int(client.get(_user_stats_key(user.id, "hits")) or 0)
            redis_misses = int(client.get(_user_stats_key(user.id, "misses")) or 0)
            cached_entries = int(client.scard(_user_keys_set(user.id)))
        except redis.RedisError:
            pass

    assistant_qs = ChatMessage.objects.filter(
        conversation__user=user,
        role=ChatMessage.ROLE_ASSISTANT,
    )
    db_total_queries = assistant_qs.count()
    db_cache_hits = assistant_qs.filter(cache_hit=True).count()
    db_cache_misses = db_total_queries - db_cache_hits
    hit_rate = (
        round((db_cache_hits / db_total_queries) * 100.0, 1)
        if db_total_queries > 0
        else None
    )

    return {
        "redis": redis_health,
        "cached_entries": cached_entries,
        "redis_hits": redis_hits,
        "redis_misses": redis_misses,
        "query_hits": db_cache_hits,
        "query_misses": db_cache_misses,
        "hit_rate_percent": hit_rate,
    }


def list_optimization_logs(user: Any, limit: int = 50) -> list[dict[str, Any]]:
    """Return recent optimization decision logs for the authenticated user."""
    logs = OptimizationLog.objects.filter(user=user).order_by("-created_at")[:limit]
    return OptimizationLogSerializer(logs, many=True).data


def get_optimizer_dashboard_state(user: Any) -> dict[str, Any]:
    """Return complete optimizer policy, live resources, cache stats, and recent logs."""
    policy = get_or_create_optimizer_policy(user)
    resources = get_host_resource_snapshot()
    recent_latency = get_recent_avg_latency_ms(user)
    cache_stats = get_cache_statistics(user)
    logs = list_optimization_logs(user, limit=30)

    return {
        "policy": OptimizerPolicySerializer(policy).data,
        "resources": resources,
        "recent_avg_latency_ms": recent_latency,
        "cache": cache_stats,
        "logs": logs,
    }


def get_optimizer_module_status() -> dict[str, Any]:
    """Return Phase 6 status for the adaptive optimizer module."""
    status_payload = build_module_status(
        module="optimizer",
        phase=6,
        summary="Rule-based Adaptive Top-K (5/3/2), Redis query caching with document invalidation, and OptimizationLog are active.",
        capabilities=[
            "Rule-based Adaptive Top-K (5 / 3 / 2)",
            "Redis query caching with TTL & document invalidation",
            "psutil CPU & RAM telemetry",
            "Optimization decision logging",
        ],
        status="healthy",
    )
    status_payload["thresholds"] = get_optimizer_configuration()
    status_payload["resources"] = get_host_resource_snapshot()
    status_payload["redis"] = check_redis_health()
    return status_payload
