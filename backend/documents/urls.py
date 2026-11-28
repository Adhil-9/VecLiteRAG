"""URL routing for documents app."""

from django.urls import path

from documents.views import (
    DocumentChunksView,
    DocumentDetailView,
    DocumentListUploadView,
    DocumentReprocessView,
    DocumentsStatusView,
)

urlpatterns = [
    path("status/", DocumentsStatusView.as_view(), name="documents-status"),
    path("", DocumentListUploadView.as_view(), name="documents-list-upload"),
    path("<uuid:document_id>/", DocumentDetailView.as_view(), name="documents-detail"),
    path(
        "<uuid:document_id>/reprocess/",
        DocumentReprocessView.as_view(),
        name="documents-reprocess",
    ),
    path(
        "<uuid:document_id>/chunks/",
        DocumentChunksView.as_view(),
        name="documents-chunks",
    ),
]
