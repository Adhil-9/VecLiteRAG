"""DRF views for document upload, listing, chunk inspection, and deletion."""

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from documents.serializers import (
    DocumentChunkSerializer,
    DocumentSerializer,
    DocumentUploadSerializer,
)
from documents.services import (
    delete_user_document,
    get_documents_module_status,
    get_user_document,
    list_document_chunks,
    list_user_documents,
    reprocess_user_document,
    upload_and_index_document,
)


class DocumentsStatusView(APIView):
    """Return documents module readiness status."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(get_documents_module_status())


class DocumentListUploadView(APIView):
    """List authenticated user's documents or upload and index a new PDF."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        docs = list_user_documents(request.user)
        return Response(DocumentSerializer(docs, many=True).data)

    def post(self, request: Request) -> Response:
        serializer = DocumentUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        document = upload_and_index_document(
            user=request.user,
            uploaded_file=serializer.validated_data["file"],
            title=serializer.validated_data.get("title"),
        )
        return Response(DocumentSerializer(document).data, status=status.HTTP_201_CREATED)


class DocumentDetailView(APIView):
    """Retrieve or delete a single user-owned document."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request, document_id: str) -> Response:
        document = get_user_document(request.user, document_id)
        return Response(DocumentSerializer(document).data)

    def delete(self, request: Request, document_id: str) -> Response:
        delete_user_document(request.user, document_id)
        return Response(status=status.HTTP_204_NO_CONTENT)


class DocumentReprocessView(APIView):
    """Re-run PDF extraction and embedding generation for a user's document."""

    permission_classes = [IsAuthenticated]

    def post(self, request: Request, document_id: str) -> Response:
        document = reprocess_user_document(request.user, document_id)
        return Response(DocumentSerializer(document).data, status=status.HTTP_200_OK)


class DocumentChunksView(APIView):
    """List extracted chunks and embedding flags for a user's document."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request, document_id: str) -> Response:
        chunks = list_document_chunks(request.user, document_id)
        return Response(DocumentChunkSerializer(chunks, many=True).data)
