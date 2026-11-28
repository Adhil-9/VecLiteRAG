"""DRF views for AI chat conversations, messaging, and query history."""

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from chat.serializers import (
    ConversationCreateSerializer,
    SendChatMessageSerializer,
)
from chat.services import (
    create_conversation,
    delete_user_conversation,
    get_chat_module_status,
    get_user_conversation_detail,
    list_query_history,
    list_user_conversations,
    send_chat_message,
)
from rag_engine.services import EmbeddingGenerationError, LLMGenerationError


class ChatStatusView(APIView):
    """Return chat module status."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(get_chat_module_status())


class ConversationListCreateView(APIView):
    """List user conversations or create a new conversation."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(list_user_conversations(request.user))

    def post(self, request: Request) -> Response:
        serializer = ConversationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        created = create_conversation(
            user=request.user,
            title=serializer.validated_data.get("title", "New Conversation"),
        )
        return Response(created, status=status.HTTP_201_CREATED)


class ConversationDetailView(APIView):
    """Retrieve or delete a single user-owned conversation."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request, conversation_id: str) -> Response:
        detail = get_user_conversation_detail(request.user, conversation_id)
        return Response(detail)

    def delete(self, request: Request, conversation_id: str) -> Response:
        delete_user_conversation(request.user, conversation_id)
        return Response(status=status.HTTP_204_NO_CONTENT)


class ChatQuerySendView(APIView):
    """Send a user question through the RAG pipeline and persist the chat turn."""

    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        serializer = SendChatMessageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            result = send_chat_message(
                user=request.user,
                query=serializer.validated_data["query"],
                conversation_id=serializer.validated_data.get("conversation_id"),
                document_ids=serializer.validated_data.get("document_ids"),
                top_k=serializer.validated_data.get("top_k"),
            )
            return Response(result, status=status.HTTP_201_CREATED)
        except (EmbeddingGenerationError, LLMGenerationError) as exc:
            return Response(
                {"detail": str(exc)},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )


class QueryHistoryView(APIView):
    """Return executed RAG query telemetry history for the authenticated user."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(list_query_history(request.user))
