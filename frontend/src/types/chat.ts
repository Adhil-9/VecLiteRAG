import type { SourceReference } from "./documents";

export interface ChatMessageRecord {
  id: string;
  conversation: string;
  role: "user" | "assistant";
  content: string;
  sources: SourceReference[];
  top_k_used: number | null;
  cache_hit: boolean;
  embedding_time_ms: number | null;
  retrieval_time_ms: number | null;
  llm_time_ms: number | null;
  response_latency_ms: number | null;
  llm_model: string;
  created_at: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  message_count: number;
  last_message_preview: string;
  created_at: string;
  updated_at: string;
}

export interface ConversationDetail {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  messages: ChatMessageRecord[];
}

export interface SendMessagePayload {
  query: string;
  conversation_id?: string | null;
  document_ids?: string[];
  top_k?: number;
}

export interface SendMessageResponse {
  conversation: {
    id: string;
    title: string;
    created_at: string;
    updated_at: string;
  };
  user_message: ChatMessageRecord;
  assistant_message: ChatMessageRecord;
}

export interface OllamaStatus {
  reachable: boolean;
  base_url: string;
  available_models: string[];
  configured_llm: string;
  configured_embedding_model: string;
  error: string | null;
}

export interface QueryHistoryItem {
  id: string;
  conversation_id: string;
  conversation_title: string;
  query: string;
  answer_preview: string;
  top_k_used: number | null;
  cache_hit: boolean;
  embedding_time_ms: number | null;
  retrieval_time_ms: number | null;
  llm_time_ms: number | null;
  response_latency_ms: number | null;
  llm_model: string;
  source_count: number;
  created_at: string;
}
