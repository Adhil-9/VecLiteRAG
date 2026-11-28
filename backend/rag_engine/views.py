"""DRF views for rag_engine vector search, configuration, and RAG query pipeline."""

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from rag_engine.serializers import (
    RAGConfigSerializer,
    RAGQueryRequestSerializer,
    SimilaritySearchRequestSerializer,
)
from rag_engine.services import (
    EmbeddingGenerationError,
    LLMGenerationError,
    check_ollama_connection,
    execute_rag_query,
    get_or_create_rag_config,
    get_rag_module_status,
    get_vector_store_summary,
    similarity_search,
    update_rag_config,
)


class RagEngineStatusView(APIView):
    """Return rag_engine module status."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(get_rag_module_status())


class VectorStoreSummaryView(APIView):
    """Return PGVector storage summary and recent chunks for the authenticated user."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(get_vector_store_summary(request.user))


class RAGConfigView(APIView):
    """Retrieve or update the authenticated user's RAG model & chunking settings."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        config = get_or_create_rag_config(request.user)
        return Response(RAGConfigSerializer(config).data)

    def patch(self, request: Request) -> Response:
        config = get_or_create_rag_config(request.user)
        serializer = RAGConfigSerializer(
            instance=config,
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        updated = update_rag_config(request.user, serializer.validated_data)
        return Response(updated, status=status.HTTP_200_OK)


class VectorSimilaritySearchView(APIView):
    """Run PGVector cosine similarity search over the user's indexed PDF chunks."""

    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        serializer = SimilaritySearchRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            result = similarity_search(
                user=request.user,
                query=serializer.validated_data["query"],
                top_k=serializer.validated_data.get("top_k"),
                document_ids=serializer.validated_data.get("document_ids"),
            )
            return Response(result, status=status.HTTP_200_OK)
        except EmbeddingGenerationError as exc:
            return Response(
                {"detail": str(exc)},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )


class OllamaStatusView(APIView):
    """Check live Ollama connectivity and pulled models."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(check_ollama_connection(request.user))


class RAGQueryView(APIView):
    """Execute end-to-end RAG retrieval and grounded answer generation."""

    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        serializer = RAGQueryRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            result = execute_rag_query(
                user=request.user,
                query=serializer.validated_data["query"],
                top_k=serializer.validated_data.get("top_k"),
                document_ids=serializer.validated_data.get("document_ids"),
                include_answer=serializer.validated_data.get("include_answer", True),
            )
            return Response(result, status=status.HTTP_200_OK)
        except (EmbeddingGenerationError, LLMGenerationError) as exc:
            return Response(
                {"detail": str(exc)},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
