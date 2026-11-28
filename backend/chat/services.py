"""Business logic for conversation management, adaptive RAG Q&A, caching, and history."""

import time
from typing import Any
from django.db import transaction
from django.db.models import Count
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import ValidationError

from analytics.models import QueryMetric
from analytics.services import record_query_metric
from chat.models import ChatMessage, Conversation
from chat.serializers import ChatMessageSerializer, ConversationSummarySerializer
from config.responses import build_module_status
from optimizer.services import (
    get_cached_rag_response,
    select_adaptive_top_k,
    set_cached_rag_response,
)
from rag_engine.services import execute_rag_query, get_or_create_rag_config


def _derive_conversation_title(query: str) -> str:
    cleaned = " ".join(query.strip().split())
    if len(cleaned) <= 56:
        return cleaned or "New Conversation"
    return f"{cleaned[:53]}..."


def list_user_conversations(user: Any) -> list[dict[str, Any]]:
    """Return user's conversations with message counts and latest message preview."""
    conversations = (
        Conversation.objects.filter(user=user)
        .annotate(message_count=Count("messages"))
        .prefetch_related("messages")
    )
    payload: list[dict[str, Any]] = []
    for conv in conversations:
        last_msg = conv.messages.order_by("-created_at").first()
        item = {
            "id": conv.id,
            "title": conv.title,
            "message_count": conv.message_count,
            "last_message_preview": (last_msg.content[:90] if last_msg else ""),
            "created_at": conv.created_at,
            "updated_at": conv.updated_at,
        }
        payload.append(ConversationSummarySerializer(item).data)
    return payload


def create_conversation(user: Any, title: str = "New Conversation") -> dict[str, Any]:
    """Create an empty conversation for the authenticated user."""
    cleaned_title = title.strip() or "New Conversation"
    conv = Conversation.objects.create(user=user, title=cleaned_title)
    return ConversationSummarySerializer(
        {
            "id": conv.id,
            "title": conv.title,
            "message_count": 0,
            "last_message_preview": "",
            "created_at": conv.created_at,
            "updated_at": conv.updated_at,
        }
    ).data


def get_user_conversation_detail(user: Any, conversation_id: Any) -> dict[str, Any]:
    """Return a user-owned conversation and all ordered messages."""
    conv = get_object_or_404(Conversation, id=conversation_id, user=user)
    messages = conv.messages.order_by("created_at")
    return {
        "id": str(conv.id),
        "title": conv.title,
        "created_at": conv.created_at.isoformat(),
        "updated_at": conv.updated_at.isoformat(),
        "messages": ChatMessageSerializer(messages, many=True).data,
    }


def delete_user_conversation(user: Any, conversation_id: Any) -> None:
    """Delete a conversation owned by the authenticated user."""
    conv = get_object_or_404(Conversation, id=conversation_id, user=user)
    conv.delete()


def send_chat_message(
    user: Any,
    query: str,
    conversation_id: Any | None = None,
    document_ids: list[Any] | None = None,
    top_k: int | None = None,
) -> dict[str, Any]:
    """Execute adaptive, Redis-cached RAG chat and persist user + assistant turns."""
    cleaned_query = query.strip()
    if not cleaned_query:
        raise ValidationError({"query": "Message query cannot be empty."})

    conversation: Conversation | None = None
    recent_history: list[dict[str, str]] = []

    if conversation_id is not None:
        conversation = get_object_or_404(Conversation, id=conversation_id, user=user)
        prior_messages = list(conversation.messages.order_by("-created_at")[:6])
        prior_messages.reverse()
        recent_history = [
            {"role": msg.role, "content": msg.content} for msg in prior_messages
        ]

    rag_config = get_or_create_rag_config(user)
    adaptive_decision = select_adaptive_top_k(user=user, requested_top_k=top_k)
    effective_top_k = adaptive_decision["top_k"]

    cache_start = time.perf_counter()
    cached_payload = get_cached_rag_response(
        user=user,
        query=cleaned_query,
        top_k=effective_top_k,
        document_ids=document_ids,
        llm_model=rag_config.llm_model,
        embed_model=rag_config.embedding_model,
    )

    if cached_payload is not None:
        cache_hit = True
        answer_text = cached_payload.get("answer", "")
        sources = cached_payload.get("sources", [])
        llm_model = cached_payload.get("llm_model", rag_config.llm_model)
        timings = {
            "embedding_time_ms": 0.0,
            "retrieval_time_ms": 0.0,
            "llm_time_ms": 0.0,
            "total_time_ms": round((time.perf_counter() - cache_start) * 1000.0, 2),
        }
    else:
        cache_hit = False
        rag_result = execute_rag_query(
            user=user,
            query=cleaned_query,
            top_k=effective_top_k,
            document_ids=document_ids,
            include_answer=True,
            history=recent_history,
        )
        answer_text = rag_result["answer"] or ""
        sources = rag_result["sources"]
        llm_model = rag_result["llm_model"]
        timings = rag_result["timings"]

        if sources:
            set_cached_rag_response(
                user=user,
                query=cleaned_query,
                top_k=effective_top_k,
                document_ids=document_ids,
                llm_model=llm_model,
                embed_model=rag_config.embedding_model,
                payload={
                    "answer": answer_text,
                    "sources": sources,
                    "llm_model": llm_model,
                },
            )

    with transaction.atomic():
        if conversation is None:
            conversation = Conversation.objects.create(
                user=user,
                title=_derive_conversation_title(cleaned_query),
            )
        elif conversation.title == "New Conversation":
            conversation.title = _derive_conversation_title(cleaned_query)
            conversation.save(update_fields=["title", "updated_at"])

        user_msg = ChatMessage.objects.create(
            conversation=conversation,
            role=ChatMessage.ROLE_USER,
            content=cleaned_query,
        )
        assistant_msg = ChatMessage.objects.create(
            conversation=conversation,
            role=ChatMessage.ROLE_ASSISTANT,
            content=answer_text,
            sources=sources,
            top_k_used=effective_top_k,
            cache_hit=cache_hit,
            embedding_time_ms=timings["embedding_time_ms"],
            retrieval_time_ms=timings["retrieval_time_ms"],
            llm_time_ms=timings["llm_time_ms"],
            response_latency_ms=timings["total_time_ms"],
            llm_model=llm_model,
        )
        conversation.save(update_fields=["updated_at"])

    record_query_metric(
        user=user,
        query_text=cleaned_query,
        mode=QueryMetric.MODE_VECLITERAG,
        top_k_used=effective_top_k,
        cache_hit=cache_hit,
        source_count=len(sources),
        embedding_time_ms=timings["embedding_time_ms"],
        retrieval_time_ms=timings["retrieval_time_ms"],
        llm_time_ms=timings["llm_time_ms"],
        total_time_ms=timings["total_time_ms"],
        snapshot={
            "cpu_percent": adaptive_decision["cpu_percent"],
            "ram_percent": adaptive_decision["ram_percent"],
            "ram_available_gb": adaptive_decision.get("ram_available_gb", 0.0),
        },
    )

    return {
        "conversation": {
            "id": str(conversation.id),
            "title": conversation.title,
            "created_at": conversation.created_at.isoformat(),
            "updated_at": conversation.updated_at.isoformat(),
        },
        "user_message": ChatMessageSerializer(user_msg).data,
        "assistant_message": ChatMessageSerializer(assistant_msg).data,
        "optimization": adaptive_decision,
    }


def list_query_history(user: Any, limit: int = 50) -> list[dict[str, Any]]:
    """Return executed assistant query telemetry paired with their user prompts."""
    assistant_msgs = (
        ChatMessage.objects.filter(
            conversation__user=user,
            role=ChatMessage.ROLE_ASSISTANT,
        )
        .select_related("conversation")
        .order_by("-created_at")[:limit]
    )

    history: list[dict[str, Any]] = []
    for msg in assistant_msgs:
        prompt = (
            ChatMessage.objects.filter(
                conversation=msg.conversation,
                role=ChatMessage.ROLE_USER,
                created_at__lte=msg.created_at,
            )
            .order_by("-created_at")
            .first()
        )
        history.append(
            {
                "id": str(msg.id),
                "conversation_id": str(msg.conversation_id),
                "conversation_title": msg.conversation.title,
                "query": prompt.content if prompt else "",
                "answer_preview": msg.content[:180],
                "top_k_used": msg.top_k_used,
                "cache_hit": msg.cache_hit,
                "embedding_time_ms": msg.embedding_time_ms,
                "retrieval_time_ms": msg.retrieval_time_ms,
                "llm_time_ms": msg.llm_time_ms,
                "response_latency_ms": msg.response_latency_ms,
                "llm_model": msg.llm_model,
                "source_count": len(msg.sources or []),
                "created_at": msg.created_at.isoformat(),
            }
        )
    return history


def get_chat_module_status() -> dict[str, Any]:
    """Return readiness status for the chat module."""
    return build_module_status(
        module="chat",
        phase=6,
        summary="Adaptive Top-K and Redis-cached multi-turn RAG chatbot active.",
        capabilities=[
            "Multi-turn conversation persistence",
            "Document-grounded Qwen 2.5 answers with page citations",
            "Redis query caching with automatic invalidation",
            "Adaptive Top-K selection per query load",
        ],
        status="healthy",
    )
