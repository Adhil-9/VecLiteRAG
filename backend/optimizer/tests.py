"""Tests for adaptive Top-K rules, Redis caching, TTL, and document invalidation."""

import tempfile
from unittest.mock import patch
import pymupdf
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from optimizer.models import OptimizationLog
from optimizer.services import select_adaptive_top_k

User = get_user_model()


class FakeRedisClient:
    """In-memory Redis stub supporting get/set/setex/incr/sets/delete/ping."""

    def __init__(self) -> None:
        self.kv: dict[str, str] = {}
        self.ttls: dict[str, int] = {}
        self.sets: dict[str, set[str]] = {}

    def ping(self) -> bool:
        return True

    def get(self, key: str) -> str | None:
        return self.kv.get(key)

    def set(self, key: str, value: str) -> bool:
        self.kv[key] = str(value)
        return True

    def setex(self, key: str, ttl: int, value: str) -> bool:
        self.kv[key] = str(value)
        self.ttls[key] = ttl
        return True

    def incr(self, key: str) -> int:
        val = int(self.kv.get(key, "0")) + 1
        self.kv[key] = str(val)
        return val

    def sadd(self, key: str, member: str) -> int:
        bucket = self.sets.setdefault(key, set())
        before = len(bucket)
        bucket.add(member)
        return len(bucket) - before

    def scard(self, key: str) -> int:
        return len(self.sets.get(key, set()))

    def smembers(self, key: str) -> set[str]:
        return set(self.sets.get(key, set()))

    def expire(self, key: str, ttl: int) -> bool:
        self.ttls[key] = ttl
        return True

    def delete(self, *keys: str) -> int:
        removed = 0
        for key in keys:
            if key in self.kv:
                del self.kv[key]
                removed += 1
            if key in self.sets:
                del self.sets[key]
        return removed


def _create_pdf_bytes(text: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    raw = doc.tobytes()
    doc.close()
    return raw


class OptimizerTests(TestCase):
    """Verify Adaptive Top-K rules, policy validation, Redis caching, and invalidation."""

    def setUp(self) -> None:
        self.client = APIClient()
        self.user = User.objects.create_user(
            username="opt_tester",
            email="opt@example.com",
            password="StrongPassword!123",
        )
        token = str(RefreshToken.for_user(self.user).access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def test_live_resources_requires_auth_and_returns_psutil_metrics(self) -> None:
        anon = APIClient()
        self.assertEqual(anon.get(reverse("optimizer-resources")).status_code, 401)
        response = self.client.get(reverse("optimizer-resources"))
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertIn("cpu_percent", data)
        self.assertIn("ram_percent", data)

    def test_policy_validation_and_adaptive_top_k_transitions(self) -> None:
        policy_url = reverse("optimizer-policy")
        bad = self.client.patch(
            policy_url,
            {"cpu_moderate_threshold": 90.0, "cpu_high_threshold": 80.0},
            format="json",
        )
        self.assertEqual(bad.status_code, 400)

        # Normal load -> Top-K = 5
        normal = select_adaptive_top_k(
            self.user,
            resources={"cpu_percent": 25.0, "ram_percent": 40.0},
            recent_avg_latency_ms=400.0,
        )
        self.assertEqual(normal["top_k"], 5)
        self.assertEqual(normal["load_tier"], OptimizationLog.TIER_NORMAL)

        # Moderate load -> Top-K = 3
        moderate = select_adaptive_top_k(
            self.user,
            resources={"cpu_percent": 70.0, "ram_percent": 55.0},
            recent_avg_latency_ms=800.0,
        )
        self.assertEqual(moderate["top_k"], 3)
        self.assertEqual(moderate["previous_top_k"], 5)
        self.assertEqual(moderate["load_tier"], OptimizationLog.TIER_MODERATE)

        # High load via latency -> Top-K = 2
        high = select_adaptive_top_k(
            self.user,
            resources={"cpu_percent": 45.0, "ram_percent": 60.0},
            recent_avg_latency_ms=3400.0,
        )
        self.assertEqual(high["top_k"], 2)
        self.assertEqual(high["previous_top_k"], 3)
        self.assertEqual(high["load_tier"], OptimizationLog.TIER_HIGH)

        logs_resp = self.client.get(reverse("optimizer-logs"))
        self.assertEqual(logs_resp.status_code, 200)
        self.assertEqual(len(logs_resp.json()), 3)

    def test_redis_caching_hit_miss_ttl_and_document_invalidation(self) -> None:
        fake_redis = FakeRedisClient()
        temp_media = tempfile.TemporaryDirectory()
        self.addCleanup(temp_media.cleanup)

        rag_mock_payload = {
            "query": "What is VecLiteRAG?",
            "answer": "VecLiteRAG is an adaptive RAG engine [Source 1, p. 1].",
            "sources": [
                {
                    "source_number": 1,
                    "chunk_id": "c1",
                    "document_id": "d1",
                    "document_title": "Doc.pdf",
                    "page_number": 1,
                    "chunk_index": 0,
                    "similarity_score": 0.99,
                    "excerpt": "VecLiteRAG is an adaptive RAG engine.",
                }
            ],
            "retrieved_chunks": [],
            "top_k": 5,
            "embedding_model": "nomic-embed-text",
            "llm_model": "qwen2.5:1.5b",
            "vector_backend": "sqlite_cosine_fallback",
            "timings": {
                "embedding_time_ms": 12.0,
                "retrieval_time_ms": 5.0,
                "llm_time_ms": 180.0,
                "total_time_ms": 197.0,
            },
        }

        with (
            patch("optimizer.services.get_redis_client", return_value=fake_redis),
            patch("optimizer.services.get_host_resource_snapshot", return_value={"cpu_percent": 20.0, "ram_percent": 30.0}),
        ):
            # 1. First query -> Cache Miss, calls execute_rag_query
            with patch("chat.services.execute_rag_query", return_value=rag_mock_payload) as mock_rag:
                resp1 = self.client.post(
                    reverse("chat-send"),
                    {"query": "What is VecLiteRAG?"},
                    format="json",
                )
            self.assertEqual(resp1.status_code, 201)
            self.assertFalse(resp1.json()["assistant_message"]["cache_hit"])
            self.assertEqual(mock_rag.call_count, 1)

            # Verify TTL was set in Redis
            cached_rag_keys = [k for k in fake_redis.kv if k.startswith("vecliterag:rag:")]
            self.assertEqual(len(cached_rag_keys), 1)
            self.assertEqual(fake_redis.ttls[cached_rag_keys[0]], 3600)

            # 2. Repeated query -> Cache Hit, execute_rag_query NOT called
            with patch("chat.services.execute_rag_query", return_value=rag_mock_payload) as mock_rag_hit:
                resp2 = self.client.post(
                    reverse("chat-send"),
                    {"query": "  what is   vecliterag? "},
                    format="json",
                )
            self.assertEqual(resp2.status_code, 201)
            self.assertTrue(resp2.json()["assistant_message"]["cache_hit"])
            self.assertEqual(mock_rag_hit.call_count, 0)

            # Overview reflects 50.0% cache hit rate (1 hit / 2 queries)
            overview = self.client.get(reverse("analytics-overview")).json()
            self.assertEqual(overview["cache_hit_rate"], 50.0)

            # 3. Uploading a new PDF invalidates user cache
            with (
                override_settings(MEDIA_ROOT=temp_media.name),
                patch("documents.services.generate_embeddings", return_value=[[0.1] * 768]),
            ):
                pdf = SimpleUploadedFile("new.pdf", _create_pdf_bytes("Updated corpus."), content_type="application/pdf")
                upload_resp = self.client.post(reverse("documents-list-upload"), {"file": pdf}, format="multipart")
            self.assertEqual(upload_resp.status_code, 201)

            # Previous cached key deleted & epoch bumped
            remaining_rag_keys = [k for k in fake_redis.kv if k.startswith("vecliterag:rag:")]
            self.assertEqual(len(remaining_rag_keys), 0)

            # 4. Query after document change is a cache miss again
            with patch("chat.services.execute_rag_query", return_value=rag_mock_payload) as mock_rag_after:
                resp3 = self.client.post(
                    reverse("chat-send"),
                    {"query": "What is VecLiteRAG?"},
                    format="json",
                )
            self.assertEqual(resp3.status_code, 201)
            self.assertFalse(resp3.json()["assistant_message"]["cache_hit"])
            self.assertEqual(mock_rag_after.call_count, 1)
