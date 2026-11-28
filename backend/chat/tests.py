"""Tests for AI chat conversations, grounded RAG responses, citations, and isolation."""

from unittest.mock import patch
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from chat.models import ChatMessage, Conversation
from documents.models import Document, DocumentChunk
from rag_engine.services import LLMGenerationError

User = get_user_model()


def _unit_vector(idx: int, dims: int = 768) -> list[float]:
    vec = [0.0] * dims
    vec[idx] = 1.0
    return vec


class ChatPipelineTests(TestCase):
    """Verify multi-turn RAG chat, source citations, latency tracking, and user isolation."""

    def setUp(self) -> None:
        self.client = APIClient()
        self.user = User.objects.create_user(
            username="chat_tester",
            email="chat@example.com",
            password="StrongPassword!123",
        )
        self.other_user = User.objects.create_user(
            username="other_chat_user",
            email="other_chat@example.com",
            password="StrongPassword!123",
        )
        token = str(RefreshToken.for_user(self.user).access_token)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        self.doc = Document.objects.create(
            user=self.user,
            title="VecLiteRAG_Thesis.pdf",
            file=SimpleUploadedFile("VecLiteRAG_Thesis.pdf", b"%PDF-1.4\n"),
            file_size_bytes=200,
            page_count=3,
            chunk_count=1,
            status=Document.STATUS_INDEXED,
        )
        DocumentChunk.objects.create(
            document=self.doc,
            user=self.user,
            chunk_index=0,
            page_number=2,
            content="Qwen 2.5 1.5B generates grounded responses using retrieved PGVector chunks.",
            token_estimate=11,
            embedding=_unit_vector(0),
        )

    def test_chat_status_requires_jwt(self) -> None:
        anon = APIClient()
        self.assertEqual(anon.get(reverse("chat-status")).status_code, 401)
        resp = self.client.get(reverse("chat-status"))
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["module"], "chat")

    def test_send_message_creates_conversation_citations_history_and_overview(self) -> None:
        with (
            patch(
                "rag_engine.services.generate_embeddings",
                return_value=[_unit_vector(0)],
            ),
            patch(
                "rag_engine.services.generate_ollama_answer",
                return_value="Qwen 2.5 1.5B generates grounded responses [Source 1, p. 2].",
            ),
        ):
            send_resp = self.client.post(
                reverse("chat-send"),
                {"query": "Which LLM generates responses in VecLiteRAG?"},
                format="json",
            )

        self.assertEqual(send_resp.status_code, 201)
        payload = send_resp.json()
        conv_id = payload["conversation"]["id"]
        assistant = payload["assistant_message"]

        self.assertIn("Qwen 2.5 1.5B", assistant["content"])
        self.assertEqual(assistant["top_k_used"], 5)
        self.assertFalse(assistant["cache_hit"])
        self.assertIsNotNone(assistant["response_latency_ms"])
        self.assertEqual(len(assistant["sources"]), 1)
        self.assertEqual(assistant["sources"][0]["document_title"], "VecLiteRAG_Thesis.pdf")
        self.assertEqual(assistant["sources"][0]["page_number"], 2)

        # Follow-up message in same conversation
        with (
            patch(
                "rag_engine.services.generate_embeddings",
                return_value=[_unit_vector(0)],
            ),
            patch(
                "rag_engine.services.generate_ollama_answer",
                return_value="It uses retrieved PGVector chunks [Source 1, p. 2].",
            ),
        ):
            follow_resp = self.client.post(
                reverse("chat-send"),
                {"conversation_id": conv_id, "query": "What storage does it retrieve from?", "top_k": 3},
                format="json",
            )
        self.assertEqual(follow_resp.status_code, 201)
        self.assertEqual(follow_resp.json()["assistant_message"]["top_k_used"], 3)

        # Conversation detail contains 4 messages (2 user + 2 assistant)
        detail = self.client.get(
            reverse("chat-conversation-detail", kwargs={"conversation_id": conv_id})
        )
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(len(detail.json()["messages"]), 4)

        # Query history and overview reflect real query counts
        queries = self.client.get(reverse("chat-queries")).json()
        self.assertEqual(len(queries), 2)

        overview = self.client.get(reverse("analytics-overview")).json()
        self.assertEqual(overview["total_queries"], 2)
        self.assertIsNotNone(overview["avg_latency_ms"])

        # Another user cannot access or delete this conversation
        other_client = APIClient()
        other_token = str(RefreshToken.for_user(self.other_user).access_token)
        other_client.credentials(HTTP_AUTHORIZATION=f"Bearer {other_token}")
        self.assertEqual(
            other_client.get(
                reverse("chat-conversation-detail", kwargs={"conversation_id": conv_id})
            ).status_code,
            404,
        )

        # Owner can delete conversation
        del_resp = self.client.delete(
            reverse("chat-conversation-detail", kwargs={"conversation_id": conv_id})
        )
        self.assertEqual(del_resp.status_code, 204)
        self.assertEqual(Conversation.objects.count(), 0)
        self.assertEqual(ChatMessage.objects.count(), 0)

    def test_ollama_failure_returns_503_without_saving_partial_turn(self) -> None:
        with (
            patch(
                "rag_engine.services.generate_embeddings",
                return_value=[_unit_vector(0)],
            ),
            patch(
                "rag_engine.services.generate_ollama_answer",
                side_effect=LLMGenerationError("Ollama connection refused"),
            ),
        ):
            resp = self.client.post(
                reverse("chat-send"),
                {"query": "Will this fail cleanly?"},
                format="json",
            )

        self.assertEqual(resp.status_code, 503)
        self.assertIn("Ollama connection refused", resp.json()["detail"])
        self.assertEqual(ChatMessage.objects.count(), 0)
