import { useCallback, useEffect, useState } from "react";
import { Clock, History, Layers, RefreshCw, Zap } from "lucide-react";
import { extractApiError } from "../api/client";
import { fetchQueryHistory } from "../api/chatApi";
import { EmptyState, ErrorBanner, LoadingState } from "../components/common/PanelState";
import { StatusBadge } from "../components/common/StatusBadge";
import type { QueryHistoryItem } from "../types/chat";

export function QueryHistoryPage() {
  const [items, setItems] = useState<QueryHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchQueryHistory();
      setItems(data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  if (loading && items.length === 0) {
    return <LoadingState message="Loading query execution history..." />;
  }

  return (
    <div className="space-y-6">
      {error && <ErrorBanner message={error} onRetry={() => void loadHistory()} />}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Query Execution History
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Actual RAG queries with embedding, retrieval, and LLM latency breakdowns
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadHistory()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 dark:border-navy-700 dark:text-slate-300 dark:hover:bg-navy-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {items.length === 0 ? (
          <EmptyState
            title="No RAG queries recorded yet"
            description="Ask questions in the AI Chat workspace to record real latency, Top-K, and source citation metrics."
            icon={History}
          />
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-navy-800 dark:bg-navy-950/60"
              >
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {item.query}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <StatusBadge
                      status={item.cache_hit ? "indexed" : "initialized"}
                      label={item.cache_hit ? "Cache Hit" : "Cache Miss"}
                    />
                    {item.top_k_used !== null && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-violet-500/25 bg-violet-500/10 px-2 py-0.5 text-violet-600 dark:text-violet-300">
                        <Layers className="h-3 w-3" />
                        Top-K {item.top_k_used}
                      </span>
                    )}
                    {item.response_latency_ms !== null && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-blue-500/25 bg-blue-500/10 px-2 py-0.5 text-blue-600 dark:text-blue-300">
                        <Clock className="h-3 w-3" />
                        {item.response_latency_ms.toFixed(1)} ms
                      </span>
                    )}
                  </div>
                </div>

                <p className="mt-2 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                  {item.answer_preview}
                </p>

                <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Embed: {(item.embedding_time_ms ?? 0).toFixed(1)} ms</span>
                  <span>Retrieval: {(item.retrieval_time_ms ?? 0).toFixed(1)} ms</span>
                  <span>LLM: {(item.llm_time_ms ?? 0).toFixed(1)} ms</span>
                  <span className="inline-flex items-center gap-1">
                    <Zap className="h-3 w-3" />
                    {item.source_count} sources
                  </span>
                  <span>{item.llm_model}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
