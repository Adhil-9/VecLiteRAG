"""URL routing for rag_engine app."""

from django.urls import path

from rag_engine.views import (
    OllamaStatusView,
    RAGConfigView,
    RAGQueryView,
    RagEngineStatusView,
    VectorSimilaritySearchView,
    VectorStoreSummaryView,
)

urlpatterns = [
    path("status/", RagEngineStatusView.as_view(), name="rag-status"),
    path("ollama-status/", OllamaStatusView.as_view(), name="rag-ollama-status"),
    path("vectors/", VectorStoreSummaryView.as_view(), name="rag-vectors"),
    path("config/", RAGConfigView.as_view(), name="rag-config"),
    path("search/", VectorSimilaritySearchView.as_view(), name="rag-search"),
    path("query/", RAGQueryView.as_view(), name="rag-query"),
]
