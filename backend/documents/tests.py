"""Tests for PDF upload, validation, PyMuPDF extraction, chunking, and embeddings."""

import tempfile
from unittest.mock import patch
import pymupdf
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from documents.models import Document, DocumentChunk
from rag_engine.services import EmbeddingGenerationError

User = get_user_model()


def _create_sample_pdf_bytes(text: str = "VecLiteRAG adaptive optimization paper.") -> bytes:
    """Create a valid in-memory PDF document using PyMuPDF."""
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


class DocumentPipelineTests(TestCase):
    """Verify PDF upload validation, extraction, chunking, user isolation, and deletion."""

    def setUp(self) -> None:
        self.temp_media = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp_media.cleanup)

        self.client = APIClient()
        self.user = User.objects.create_user(
            username="doc_owner",
            email="owner@example.com",
            password="StrongPassword!123",
        )
        self.other_user = User.objects.create_user(
            username="other_user",
            email="other@example.com",
            password="StrongPassword!123",
        )
        token = str(RefreshToken.for_user(self.user).access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        self.upload_url = reverse("documents-list-upload")

    def test_documents_status_requires_jwt(self) -> None:
        anon = APIClient()
        self.assertEqual(anon.get(reverse("documents-status")).status_code, 401)
        resp = self.client.get(reverse("documents-status"))
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["module"], "documents")

    def test_rejects_non_pdf_upload(self) -> None:
        bad_file = SimpleUploadedFile("notes.txt", b"hello world", content_type="text/plain")
        resp = self.client.post(self.upload_url, {"file": bad_file}, format="multipart")
        self.assertEqual(resp.status_code, 400)

        fake_pdf = SimpleUploadedFile(
            "fake.pdf", b"not a real pdf header", content_type="application/pdf"
        )
        resp_fake = self.client.post(self.upload_url, {"file": fake_pdf}, format="multipart")
        self.assertEqual(resp_fake.status_code, 400)

    def test_upload_extract_chunk_embed_and_user_isolation(self) -> None:
        with override_settings(MEDIA_ROOT=self.temp_media.name):
            pdf_bytes = _create_sample_pdf_bytes(
                "VecLiteRAG uses adaptive Top-K retrieval and Redis caching for fast RAG."
            )
            uploaded = SimpleUploadedFile(
                "research.pdf", pdf_bytes, content_type="application/pdf"
            )
            mock_vector = [0.05] * 768

            with patch(
                "documents.services.generate_embeddings",
                return_value=[mock_vector],
            ):
                resp = self.client.post(
                    self.upload_url,
                    {"file": uploaded, "title": "Research Paper"},
                    format="multipart",
                )

            self.assertEqual(resp.status_code, 201)
            data = resp.json()
            self.assertEqual(data["status"], Document.STATUS_INDEXED)
            self.assertEqual(data["page_count"], 1)
            self.assertEqual(data["chunk_count"], 1)
            doc_id = data["id"]

            # Overview reflects actual uploaded document count
            overview = self.client.get(reverse("analytics-overview")).json()
            self.assertEqual(overview["total_documents"], 1)

            # Chunk inspection returns embedded chunk
            chunks_resp = self.client.get(
                reverse("documents-chunks", kwargs={"document_id": doc_id})
            )
            self.assertEqual(chunks_resp.status_code, 200)
            self.assertEqual(len(chunks_resp.json()), 1)
            self.assertTrue(chunks_resp.json()[0]["has_embedding"])

            # Another user cannot read or delete this document
            other_client = APIClient()
            other_token = str(RefreshToken.for_user(self.other_user).access_token)
            other_client.credentials(HTTP_AUTHORIZATION=f"Bearer {other_token}")
            self.assertEqual(
                other_client.get(
                    reverse("documents-detail", kwargs={"document_id": doc_id})
                ).status_code,
                404,
            )

            # Owner can delete document and chunks cascade
            del_resp = self.client.delete(
                reverse("documents-detail", kwargs={"document_id": doc_id})
            )
            self.assertEqual(del_resp.status_code, 204)
            self.assertEqual(Document.objects.count(), 0)
            self.assertEqual(DocumentChunk.objects.count(), 0)

    def test_embedding_failure_marks_document_failed(self) -> None:
        with override_settings(MEDIA_ROOT=self.temp_media.name):
            pdf_bytes = _create_sample_pdf_bytes("Ollama offline fallback test.")
            uploaded = SimpleUploadedFile(
                "offline.pdf", pdf_bytes, content_type="application/pdf"
            )
            with patch(
                "documents.services.generate_embeddings",
                side_effect=EmbeddingGenerationError("Ollama unreachable"),
            ):
                resp = self.client.post(
                    self.upload_url, {"file": uploaded}, format="multipart"
                )

            self.assertEqual(resp.status_code, 201)
            self.assertEqual(resp.json()["status"], Document.STATUS_FAILED)
            self.assertIn("Ollama unreachable", resp.json()["error_message"])

            # Reprocess succeeds once Ollama embedding service recovers
            doc_id = resp.json()["id"]
            with patch(
                "documents.services.generate_embeddings",
                return_value=[[0.1] * 768],
            ):
                retry_resp = self.client.post(
                    reverse("documents-reprocess", kwargs={"document_id": doc_id})
                )
            self.assertEqual(retry_resp.status_code, 200)
            self.assertEqual(retry_resp.json()["status"], Document.STATUS_INDEXED)
            self.assertEqual(retry_resp.json()["chunk_count"], 1)
