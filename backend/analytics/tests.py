"""Tests for latency monitoring, P50/P95 percentiles, psutil sampling, and benchmarking."""

from unittest.mock import patch
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from analytics.models import BenchmarkResult, QueryMetric, ResourceSample
from analytics.services import calculate_percentile, record_query_metric
from documents.models import Document
from optimizer.tests import FakeRedisClient

User = get_user_model()


class AnalyticsMonitoringTests(TestCase):
    """Verify percentile math, QueryMetric persistence, ResourceSample, and benchmarks."""

    def setUp(self) -> None:
        self.client = APIClient()
        self.user = User.objects.create_user(
            username="analytics_tester",
            email="analytics@example.com",
            password="StrongPassword!123",
        )
        token = str(RefreshToken.for_user(self.user).access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def test_health_endpoint_is_public_and_healthy(self) -> None:
        anon = APIClient()
        response = anon.get(reverse("api-health"))
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["status"], "healthy")
        self.assertTrue(data["runtime"]["database_connected"])

    def test_overview_endpoint_requires_auth_and_returns_real_metrics(self) -> None:
        anon = APIClient()
        self.assertEqual(anon.get(reverse("analytics-overview")).status_code, 401)

        response = self.client.get(reverse("analytics-overview"))
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["total_documents"], 0)
        self.assertEqual(data["total_queries"], 0)
        self.assertIsNone(data["avg_latency_ms"])
        self.assertIsNone(data["cache_hit_rate"])
        self.assertIsNone(data["latest_benchmark"])
        self.assertGreaterEqual(ResourceSample.objects.count(), 1)

    def test_percentile_math_and_performance_summary_aggregation(self) -> None:
        self.assertIsNone(calculate_percentile([], 50))
        self.assertEqual(calculate_percentile([100.0, 200.0, 300.0, 400.0], 50), 250.0)
        self.assertEqual(calculate_percentile([10.0, 20.0, 30.0, 40.0, 100.0], 95), 88.0)

        latencies = [100.0, 200.0, 300.0, 400.0, 500.0]
        for idx, total_ms in enumerate(latencies):
            record_query_metric(
                user=self.user,
                query_text=f"Sample query {idx}",
                mode=QueryMetric.MODE_VECLITERAG,
                top_k_used=5,
                cache_hit=(idx == 0),
                source_count=2,
                embedding_time_ms=10.0,
                retrieval_time_ms=20.0,
                llm_time_ms=total_ms - 30.0,
                total_time_ms=total_ms,
            )

        resp = self.client.get(reverse("analytics-summary"), {"range": "24h"})
        self.assertEqual(resp.status_code, 200)
        payload = resp.json()
        summary = payload["summary"]
        self.assertEqual(summary["total_queries"], 5)
        self.assertEqual(summary["cache_hits"], 1)
        self.assertEqual(summary["cache_misses"], 4)
        self.assertEqual(summary["cache_hit_rate"], 20.0)
        self.assertEqual(summary["avg_latency_ms"], 300.0)
        self.assertEqual(summary["p50_latency_ms"], 300.0)
        self.assertEqual(summary["p95_latency_ms"], 480.0)
        self.assertGreaterEqual(len(payload["volume_series"]), 1)

        empty_window = self.client.get(
            reverse("analytics-summary"),
            {"start_date": "2099-01-01", "end_date": "2099-01-02"},
        )
        self.assertEqual(empty_window.status_code, 200)
        self.assertEqual(empty_window.json()["summary"]["total_queries"], 0)

        sample_resp = self.client.post(reverse("analytics-resources"))
        self.assertEqual(sample_resp.status_code, 201)
        self.assertIn("ram_available_gb", sample_resp.json())

    def test_traditional_vs_vecliterag_benchmark_execution(self) -> None:
        benchmarks_url = reverse("analytics-benchmarks")

        # Cannot benchmark without indexed documents
        no_docs_resp = self.client.post(
            benchmarks_url,
            {"queries": ["What is VecLiteRAG?"]},
            format="json",
        )
        self.assertEqual(no_docs_resp.status_code, 400)

        Document.objects.create(
            user=self.user,
            title="Bench.pdf",
            file=SimpleUploadedFile("Bench.pdf", b"%PDF-1.4\n"),
            file_size_bytes=120,
            page_count=1,
            chunk_count=1,
            status=Document.STATUS_INDEXED,
        )

        fake_redis = FakeRedisClient()
        mock_rag_res = {
            "query": "Explain adaptive Top-K",
            "answer": "Adaptive Top-K adjusts retrieval count based on load [Source 1, p. 1].",
            "sources": [
                {
                    "source_number": 1,
                    "chunk_id": "c1",
                    "document_id": "d1",
                    "document_title": "Bench.pdf",
                    "page_number": 1,
                    "chunk_index": 0,
                    "similarity_score": 0.92,
                    "excerpt": "Adaptive Top-K adjusts retrieval count.",
                }
            ],
            "retrieved_chunks": [],
            "top_k": 5,
            "embedding_model": "nomic-embed-text",
            "llm_model": "qwen2.5:1.5b",
            "vector_backend": "sqlite_cosine_fallback",
            "timings": {
                "embedding_time_ms": 15.0,
                "retrieval_time_ms": 10.0,
                "llm_time_ms": 200.0,
                "total_time_ms": 225.0,
            },
        }

        with (
            patch("optimizer.services.get_redis_client", return_value=fake_redis),
            patch(
                "optimizer.services.get_host_resource_snapshot",
                return_value={"cpu_percent": 30.0, "ram_percent": 45.0, "ram_available_gb": 4.0},
            ),
            patch(
                "analytics.services.get_host_resource_snapshot",
                return_value={"cpu_percent": 30.0, "ram_percent": 45.0, "ram_available_gb": 4.0},
            ),
            patch("analytics.services.execute_rag_query", return_value=mock_rag_res) as mock_exec,
        ):
            run_resp = self.client.post(
                benchmarks_url,
                {
                    "name": "Thesis Evaluation Run 1",
                    "fixed_top_k": 5,
                    "queries": [
                        "Explain adaptive Top-K",
                        "Explain adaptive Top-K",
                    ],
                },
                format="json",
            )

        self.assertEqual(run_resp.status_code, 201)
        data = run_resp.json()
        self.assertEqual(data["total_runs_per_mode"], 2)
        self.assertEqual(data["traditional_cache_hit_rate"], 0.0)
        # Second identical query in VecLiteRAG hits Redis cache -> 50% hit rate
        self.assertEqual(data["veclite_cache_hit_rate"], 50.0)
        # Traditional executed 2 times + VecLiteRAG executed 1 uncached + 1 cached = 3 total RAG calls
        self.assertEqual(mock_exec.call_count, 3)
        self.assertEqual(data["traditional_avg_similarity"], 0.92)
        self.assertEqual(data["veclite_avg_similarity"], 0.92)

        # Overview includes latest_benchmark
        overview = self.client.get(reverse("analytics-overview")).json()
        self.assertIsNotNone(overview["latest_benchmark"])
        self.assertEqual(overview["latest_benchmark"]["name"], "Thesis Evaluation Run 1")

        # Delete benchmark
        del_resp = self.client.delete(
            reverse("analytics-benchmark-detail", kwargs={"benchmark_id": data["id"]})
        )
        self.assertEqual(del_resp.status_code, 204)
        self.assertEqual(BenchmarkResult.objects.count(), 0)
