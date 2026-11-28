"""URL routing for chat app."""

from django.urls import path

from chat.views import (
    ChatQuerySendView,
    ChatStatusView,
    ConversationDetailView,
    ConversationListCreateView,
    QueryHistoryView,
)

urlpatterns = [
    path("status/", ChatStatusView.as_view(), name="chat-status"),
    path("conversations/", ConversationListCreateView.as_view(), name="chat-conversations"),
    path(
        "conversations/<uuid:conversation_id>/",
        ConversationDetailView.as_view(),
        name="chat-conversation-detail",
    ),
    path("send/", ChatQuerySendView.as_view(), name="chat-send"),
    path("queries/", QueryHistoryView.as_view(), name="chat-queries"),
]
