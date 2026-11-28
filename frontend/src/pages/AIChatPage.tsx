import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bot,
  Clock,
  FileText,
  Layers,
  Loader2,
  MessageSquarePlus,
  Send,
  Sparkles,
  Trash2,
  User,
  Zap,
} from "lucide-react";
import { extractApiError } from "../api/client";
import {
  createConversation,
  deleteConversation,
  fetchConversationDetail,
  fetchConversations,
  fetchOllamaStatus,
  sendChatMessage,
} from "../api/chatApi";
import { fetchDocuments } from "../api/documentsApi";
import { EmptyState, ErrorBanner, LoadingState } from "../components/common/PanelState";
import { StatusBadge } from "../components/common/StatusBadge";
import type {
  ChatMessageRecord,
  ConversationSummary,
  OllamaStatus,
} from "../types/chat";
import type { DocumentRecord } from "../types/documents";

interface AIChatPageProps {
  onQueryCompleted?: () => void;
}

export function AIChatPage({ onQueryCompleted }: AIChatPageProps) {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    null
  );
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string>("all");
  const [ollamaStatus, setOllamaStatus] = useState<OllamaStatus | null>(null);

  const [loadingSidebar, setLoadingSidebar] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState("");

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, sending]);

  const loadInitialData = useCallback(async () => {
    setLoadingSidebar(true);
    setError(null);
    try {
      const [convList, docList, ollama] = await Promise.all([
        fetchConversations(),
        fetchDocuments(),
        fetchOllamaStatus(),
      ]);
      setConversations(convList);
      setDocuments(docList.filter((d) => d.status === "indexed"));
      setOllamaStatus(ollama);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoadingSidebar(false);
    }
  }, []);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  const selectConversation = async (conversationId: string) => {
    setActiveConversationId(conversationId);
    setLoadingThread(true);
    setError(null);
    try {
      const detail = await fetchConversationDetail(conversationId);
      setMessages(detail.messages);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoadingThread(false);
    }
  };

  const handleNewConversation = async () => {
    setError(null);
    try {
      const created = await createConversation("New Conversation");
      setConversations((prev) => [created, ...prev]);
      setActiveConversationId(created.id);
      setMessages([]);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleDeleteConversation = async (
    event: React.MouseEvent,
    conversationId: string
  ) => {
    event.stopPropagation();
    setError(null);
    try {
      await deleteConversation(conversationId);
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      if (activeConversationId === conversationId) {
        setActiveConversationId(null);
        setMessages([]);
      }
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleSend = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setError(null);
    try {
      const response = await sendChatMessage({
        query: trimmed,
        conversation_id: activeConversationId,
        document_ids: selectedDocId === "all" ? undefined : [selectedDocId],
      });

      setInput("");
      setActiveConversationId(response.conversation.id);
      setMessages((prev) => [
        ...prev,
        response.user_message,
        response.assistant_message,
      ]);

      const updatedConvs = await fetchConversations();
      setConversations(updatedConvs);
      onQueryCompleted?.();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && <ErrorBanner message={error} onRetry={() => void loadInitialData()} />}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Conversation History Sidebar */}
        <aside className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90 lg:col-span-4 xl:col-span-3">
          <button
            type="button"
            onClick={() => void handleNewConversation()}
            className="mb-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:from-blue-500 hover:to-violet-500"
          >
            <MessageSquarePlus className="h-4 w-4" />
            <span>New Conversation</span>
          </button>

          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Chat History
          </div>

          {loadingSidebar ? (
            <LoadingState message="Loading conversations..." />
          ) : conversations.length === 0 ? (
            <EmptyState
              title="No conversations yet"
              description="Ask a question about your indexed PDFs to start a grounded thread."
              icon={Bot}
            />
          ) : (
            <div className="max-h-[540px] space-y-1.5 overflow-y-auto pr-1">
              {conversations.map((conv) => {
                const isActive = conv.id === activeConversationId;
                return (
                  <div
                    key={conv.id}
                    onClick={() => void selectConversation(conv.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void selectConversation(conv.id);
                    }}
                    className={`group flex cursor-pointer items-start justify-between gap-2 rounded-xl border px-3 py-2.5 transition ${
                      isActive
                        ? "border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-300"
                        : "border-transparent bg-slate-50/70 text-slate-700 hover:border-slate-200 hover:bg-slate-100 dark:bg-navy-950/60 dark:text-slate-300 dark:hover:border-navy-700 dark:hover:bg-navy-800/70"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">{conv.title}</p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {conv.last_message_preview || "Empty conversation"}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Delete conversation"
                      onClick={(e) => void handleDeleteConversation(e, conv.id)}
                      className="rounded-md p-1 text-slate-400 opacity-70 transition hover:bg-rose-500/15 hover:text-rose-500 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        {/* Main Chat Workspace */}
        <section className="flex h-[680px] flex-col rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90 lg:col-span-8 xl:col-span-9">
          {/* Chat Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-navy-800">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-4 w-4 text-blue-500" />
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                Document-Grounded RAG Assistant
              </span>
              {ollamaStatus && (
                <StatusBadge
                  status={ollamaStatus.reachable ? "healthy" : "degraded"}
                  label={
                    ollamaStatus.reachable
                      ? `Ollama (${ollamaStatus.configured_llm})`
                      : "Ollama Offline"
                  }
                />
              )}
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Scope:
              </label>
              <select
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="max-w-[220px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-slate-200"
              >
                <option value="all">
                  All Indexed PDFs ({documents.length})
                </option>
                {documents.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Message Stream */}
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {loadingThread ? (
              <LoadingState message="Loading conversation history..." />
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <EmptyState
                  title="Ask Questions Across Your PDF Knowledge Base"
                  description={
                    documents.length > 0
                      ? "Queries embed via Nomic Embed Text, retrieve top-K chunks from PGVector, and synthesize grounded answers with Ollama Qwen 2.5."
                      : "Upload and index at least one PDF in the Documents section to begin grounded question answering."
                  }
                  icon={Bot}
                />
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === "user";
                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    {!isUser && (
                      <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 text-white">
                        <Bot className="h-4 w-4" />
                      </div>
                    )}

                    <div
                      className={`max-w-[85%] space-y-3 rounded-2xl px-4 py-3 ${
                        isUser
                          ? "bg-gradient-to-r from-blue-600 to-violet-600 text-white"
                          : "border border-slate-200 bg-slate-50 text-slate-900 dark:border-navy-700 dark:bg-navy-950/80 dark:text-slate-100"
                      }`}
                    >
                      <p className="whitespace-pre-wrap text-sm leading-relaxed">
                        {msg.content}
                      </p>

                      {/* Assistant Telemetry Badges */}
                      {!isUser && (
                        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-2.5 font-mono text-[11px] dark:border-navy-800">
                          {msg.response_latency_ms !== null && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-slate-600 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-300">
                              <Clock className="h-3 w-3 text-blue-500" />
                              {msg.response_latency_ms.toFixed(1)} ms
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 ${
                              msg.cache_hit
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : "border-slate-200 bg-white text-slate-600 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-400"
                            }`}
                          >
                            <Zap className="h-3 w-3" />
                            {msg.cache_hit ? "Cache Hit" : "Cache Miss"}
                          </span>
                          {msg.top_k_used !== null && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-violet-600 dark:text-violet-300">
                              <Layers className="h-3 w-3" />
                              Top-K: {msg.top_k_used}
                            </span>
                          )}
                          {msg.llm_model && (
                            <span className="text-slate-400 dark:text-slate-500">
                              {msg.llm_model}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Grounded PDF Source References */}
                      {!isUser && msg.sources && msg.sources.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Source References ({msg.sources.length})
                          </p>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {msg.sources.map((src) => (
                              <div
                                key={`${src.chunk_id}-${src.source_number}`}
                                className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-navy-800 dark:bg-navy-900/90"
                              >
                                <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                                  <span className="flex items-center gap-1 truncate font-semibold text-blue-600 dark:text-blue-400">
                                    <FileText className="h-3 w-3 shrink-0" />
                                    [{src.source_number}] {src.document_title}
                                  </span>
                                  <span className="shrink-0 text-slate-500 dark:text-slate-400">
                                    p. {src.page_number}
                                  </span>
                                </div>
                                <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                                  {src.excerpt}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {isUser && (
                      <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-200">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {sending && (
              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/15 text-blue-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </div>
                <span>
                  Retrieving PGVector context and generating grounded answer...
                </span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Prompt Composer */}
          <form
            onSubmit={(e) => void handleSend(e)}
            className="border-t border-slate-200 p-4 dark:border-navy-800"
          >
            <div className="flex items-end gap-3">
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder="Ask a question grounded in your uploaded PDF documents..."
                disabled={sending}
                className="flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:from-blue-500 hover:to-violet-500 disabled:opacity-50"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">Ask</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
