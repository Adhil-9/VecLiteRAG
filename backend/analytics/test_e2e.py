"""End-to-end integration test exercising the complete VecLiteRAG user workflow."""

import tempfile
from unittest.mock import patch
import pymupdf
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from optimizer.tests import FakeRedisClient


def _sample_pdf(text: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    raw = doc.tobytes()
    doc.close()
    return raw


class EndToEndWorkflowTests(TestCase):
    """Verify full lifecycle: Auth -> Config -> PDF -> Search -> Chat -> Cache -> Benchmark -> Delete."""

    def test_complete_application_workflow(self) -> None:
        client = APIClient()
        temp_media = tempfile.TemporaryDirectory()
        self.addCleanup(temp_media.cleanup)
        fake_redis = FakeRedisClient()

        # 1. Public health check
        health = client.get(reverse("api-health"))
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()["status"], "healthy")

        # 2. Register & authenticate
        reg = client.post(
            reverse("accounts-register"),
            {
                "username": "e2e_user",
                "email": "e2e@example.com",
                "full_name": "E2E Evaluator",
                "password": "StrongPassword!123",
                "confirm_password": "StrongPassword!123",
            },
            format="json",
        )
        self.assertEqual(reg.status_code, 201)
        tokens = reg.json()["tokens"]
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")

        # 3. Configure RAG models
        cfg = client.patch(
            reverse("rag-config"),
            {"llm_model": "qwen2.5:1.5b", "embedding_model": "nomic-embed-text"},
            format="json",
        )
        self.assertEqual(cfg.status_code, 200)

        unit_vec = [0.0] * 768
        unit_vec[0] = 1.0

        mock_resources = {
            "cpu_percent": 22.0,
            "ram_percent": 40.0,
            "ram_used_gb": 3.2,
            "ram_total_gb": 8.0,
            "ram_available_gb": 4.8,
            "cpu_count": 4,
        }

        with (
            override_settings(MEDIA_ROOT=temp_media.name),
            patch("optimizer.services.get_redis_client", return_value=fake_redis),
            patch("optimizer.services.get_host_resource_snapshot", return_value=mock_resources),
            patch("analytics.services.get_host_resource_snapshot", return_value=mock_resources),
            patch("documents.services.generate_embeddings", return_value=[unit_vec]),
            patch("rag_engine.services.generate_embeddings", return_value=[unit_vec]),
            patch(
                "rag_engine.services.generate_ollama_answer",
                return_value="VecLiteRAG combines Redis caching and Adaptive Top-K [Source 1, p. 1].",
            ),
        ):
            # 4. Upload and index PDF
            pdf = SimpleUploadedFile(
                "architecture.pdf",
                _sample_pdf("VecLiteRAG combines Redis caching and Adaptive Top-K."),
                content_type="application/pdf",
            )
            upload = client.post(
                reverse("documents-list-upload"),
                {"file": pdf, "title": "Architecture Paper"},
                format="multipart",
            )
            self.assertEqual(upload.status_code, 201)
            doc_id = upload.json()["id"]
            self.assertEqual(upload.json()["status"], "indexed")

            # 5. Semantic vector search
            search = client.post(
                reverse("rag-search"),
                {"query": "What does VecLiteRAG combine?", "top_k": 3},
                format="json",
            )
            self.assertEqual(search.status_code, 200)
            self.assertEqual(len(search.json()["results"]), 1)

            # 6. Chat turn 1 (Cache Miss) + turn 2 repeated (Cache Hit)
            chat1 = client.post(
                reverse("chat-send"),
                {"query": "What does VecLiteRAG combine?"},
                format="json",
            )
            self.assertEqual(chat1.status_code, 201)
            self.assertFalse(chat1.json()["assistant_message"]["cache_hit"])

            chat2 = client.post(
                reverse("chat-send"),
                {"query": "What does VecLiteRAG combine?"},
                format="json",
            )
            self.assertEqual(chat2.status_code, 201)
            self.assertTrue(chat2.json()["assistant_message"]["cache_hit"])

            # 7. Run comparative benchmark
            bench = client.post(
                reverse("analytics-benchmarks"),
                {
                    "name": "E2E Benchmark",
                    "fixed_top_k": 5,
                    "queries": [
                        "What does VecLiteRAG combine?",
                        "What does VecLiteRAG combine?",
                    ],
                },
                format="json",
            )
            self.assertEqual(bench.status_code, 201)
            self.assertEqual(bench.json()["veclite_cache_hit_rate"], 50.0)

            # 8. Verify overview & analytics reflect real counts
            overview = client.get(reverse("analytics-overview")).json()
            self.assertEqual(overview["total_documents"], 1)
            self.assertGreaterEqual(overview["total_queries"], 6)
            self.assertIsNotNone(overview["latest_benchmark"])

            summary = client.get(reverse("analytics-summary"), {"range": "24h"}).json()
            self.assertIsNotNone(summary["summary"]["p50_latency_ms"])
            self.assertIsNotNone(summary["summary"]["p95_latency_ms"])

            # 9. Delete document -> invalidates Redis cache
            del_doc = client.delete(
                reverse("documents-detail", kwargs={"document_id": doc_id})
            )
            self.assertEqual(del_doc.status_code, 204)

        # 10. Logout invalidates refresh token
        logout = client.post(
            reverse("accounts-logout"),
            {"refresh": tokens["refresh"]},
            format="json",
        )
        self.assertEqual(logout.status_code, 200)
