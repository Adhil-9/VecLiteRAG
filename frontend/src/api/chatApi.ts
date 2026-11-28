import { apiClient } from "./client";
import type {
  ConversationDetail,
  ConversationSummary,
  OllamaStatus,
  QueryHistoryItem,
  SendMessagePayload,
  SendMessageResponse,
} from "../types/chat";

export async function fetchConversations(): Promise<ConversationSummary[]> {
  const response = await apiClient.get<ConversationSummary[]>(
    "/chat/conversations/"
  );
  return response.data;
}

export async function createConversation(
  title = "New Conversation"
): Promise<ConversationSummary> {
  const response = await apiClient.post<ConversationSummary>(
    "/chat/conversations/",
    { title }
  );
  return response.data;
}

export async function fetchConversationDetail(
  conversationId: string
): Promise<ConversationDetail> {
  const response = await apiClient.get<ConversationDetail>(
    `/chat/conversations/${conversationId}/`
  );
  return response.data;
}

export async function deleteConversation(conversationId: string): Promise<void> {
  await apiClient.delete(`/chat/conversations/${conversationId}/`);
}

export async function sendChatMessage(
  payload: SendMessagePayload
): Promise<SendMessageResponse> {
  const response = await apiClient.post<SendMessageResponse>(
    "/chat/send/",
    payload,
    { timeout: 180000 }
  );
  return response.data;
}

export async function fetchOllamaStatus(): Promise<OllamaStatus> {
  const response = await apiClient.get<OllamaStatus>("/rag/ollama-status/");
  return response.data;
}

export async function fetchQueryHistory(): Promise<QueryHistoryItem[]> {
  const response = await apiClient.get<QueryHistoryItem[]>("/chat/queries/");
  return response.data;
}
