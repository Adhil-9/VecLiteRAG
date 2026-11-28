"""Tests for rag_engine PGVector search, RAGConfig, and end-to-end RAG query pipeline."""

from unittest.mock import patch
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from documents.models import Document, DocumentChunk

User = get_user_model()


def _unit_vector(dominant_index: int, dims: int = 768) -> list[float]:
    vec = [0.0] * dims
    vec[dominant_index] = 1.0
    return vec


class RagEnginePipelineTests(TestCase):
    """Verify RAGConfig, cosine similarity retrieval, user isolation, and RAG query."""

    def setUp(self) -> None:
        self.client = APIClient()
        self.user = User.objects.create_user(
            username="rag_tester",
            email="rag@example.com",
            password="StrongPassword!123",
        )
        self.other_user = User.objects.create_user(
            username="other_rag_user",
            email="other_rag@example.com",
            password="StrongPassword!123",
        )
        token = str(RefreshToken.for_user(self.user).access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        self.doc = Document.objects.create(
            user=self.user,
            title="AdaptiveRAG.pdf",
            file=SimpleUploadedFile("AdaptiveRAG.pdf", b"%PDF-1.4\n"),
            file_size_bytes=120,
            page_count=2,
            chunk_count=2,
            status=Document.STATUS_INDEXED,
            embedding_model="nomic-embed-text",
        )
        self.chunk_relevant = DocumentChunk.objects.create(
            document=self.doc,
            user=self.user,
            chunk_index=0,
            page_number=1,
            content="Adaptive Top-K lowers retrieval K from 5 to 2 under high CPU load.",
            token_estimate=13,
            embedding=_unit_vector(0),
        )
        self.chunk_other_topic = DocumentChunk.objects.create(
            document=self.doc,
            user=self.user,
            chunk_index=1,
            page_number=2,
            content="Docker Compose packages PostgreSQL and Redis for EC2 deployment.",
            token_estimate=10,
            embedding=_unit_vector(1),
        )

        # Chunk belonging to a different user must never be retrieved
        other_doc = Document.objects.create(
            user=self.other_user,
            title="Private.pdf",
            file=SimpleUploadedFile("Private.pdf", b"%PDF-1.4\n"),
            file_size_bytes=100,
            page_count=1,
            chunk_count=1,
            status=Document.STATUS_INDEXED,
        )
        DocumentChunk.objects.create(
            document=other_doc,
            user=self.other_user,
            chunk_index=0,
            page_number=1,
            content="Confidential chunk owned by another user.",
            token_estimate=6,
            embedding=_unit_vector(0),
        )

    def test_rag_status_and_vector_summary(self) -> None:
        anon = APIClient()
        self.assertEqual(anon.get(reverse("rag-status")).status_code, 401)

        status_resp = self.client.get(reverse("rag-status"))
        self.assertEqual(status_resp.status_code, 200)
        self.assertEqual(status_resp.json()["module"], "rag_engine")

        vectors_resp = self.client.get(reverse("rag-vectors"))
        self.assertEqual(vectors_resp.status_code, 200)
        summary = vectors_resp.json()
        self.assertEqual(summary["indexed_documents"], 1)
        self.assertEqual(summary["total_chunks"], 2)
        self.assertEqual(summary["embedded_chunks"], 2)

    def test_rag_config_get_and_patch_validation(self) -> None:
        config_url = reverse("rag-config")
        resp = self.client.get(config_url)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["embedding_model"], "nomic-embed-text")
        self.assertEqual(resp.json()["llm_model"], "qwen2.5:1.5b")

        # Invalid overlap >= chunk_size rejected
        bad = self.client.patch(
            config_url,
            {"chunk_size": 300, "chunk_overlap": 400},
            format="json",
        )
        self.assertEqual(bad.status_code, 400)

        updated = self.client.patch(
            config_url,
            {"llm_model": "qwen2.5:3b", "default_top_k": 3},
            format="json",
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["llm_model"], "qwen2.5:3b")
        self.assertEqual(updated.json()["default_top_k"], 3)

    def test_similarity_search_ranks_closest_user_chunk_first(self) -> None:
        with patch(
            "rag_engine.services.generate_embeddings",
            return_value=[_unit_vector(0)],
        ):
            resp = self.client.post(
                reverse("rag-search"),
                {"query": "How does Adaptive Top-K work?", "top_k": 2},
                format="json",
            )

        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["top_k"], 2)
        self.assertEqual(len(data["results"]), 2)
        self.assertEqual(data["results"][0]["chunk_id"], str(self.chunk_relevant.id))
        self.assertEqual(data["results"][0]["similarity_score"], 1.0)
        self.assertEqual(data["results"][0]["page_number"], 1)
        # Ensure other user's chunk was never returned
        returned_titles = {item["document_title"] for item in data["results"]}
        self.assertEqual(returned_titles, {"AdaptiveRAG.pdf"})

    def test_rag_query_pipeline_returns_grounded_answer_sources_and_timings(self) -> None:
        with (
            patch(
                "rag_engine.services.generate_embeddings",
                return_value=[_unit_vector(0)],
            ),
            patch(
                "rag_engine.services.generate_ollama_answer",
                return_value="Adaptive Top-K reduces K from 5 to 2 under high CPU load [Source 1, p. 1].",
            ),
        ):
            resp = self.client.post(
                reverse("rag-query"),
                {"query": "What happens to Top-K under high CPU load?", "top_k": 1},
                format="json",
            )

        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertIn("Adaptive Top-K reduces K", data["answer"])
        self.assertEqual(len(data["sources"]), 1)
        self.assertEqual(data["sources"][0]["document_title"], "AdaptiveRAG.pdf")
        self.assertEqual(data["sources"][0]["page_number"], 1)
        self.assertIn("embedding_time_ms", data["timings"])
        self.assertIn("retrieval_time_ms", data["timings"])
        self.assertIn("llm_time_ms", data["timings"])
        self.assertIn("total_time_ms", data["timings"])
