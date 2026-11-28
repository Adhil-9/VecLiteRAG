import React, { useCallback, useEffect, useState } from "react";
import { Cpu, Database, FileText, Layers, Loader2, Search } from "lucide-react";
import { extractApiError } from "../api/client";
import { fetchVectorStoreSummary, searchVectorStore } from "../api/documentsApi";
import { MetricCard } from "../components/common/MetricCard";
import { EmptyState, ErrorBanner, LoadingState } from "../components/common/PanelState";
import { StatusBadge } from "../components/common/StatusBadge";
import type { SimilaritySearchResponse, VectorStoreSummary } from "../types/documents";

export function VectorDatabasePage() {
  const [summary, setSummary] = useState<VectorStoreSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [topK, setTopK] = useState(5);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResult, setSearchResult] = useState<SimilaritySearchResponse | null>(
    null
  );

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchVectorStoreSummary();
      setSummary(data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const handleSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setSearchError(null);
    try {
      const result = await searchVectorStore(query.trim(), topK);
      setSearchResult(result);
    } catch (err) {
      setSearchError(extractApiError(err));
    } finally {
      setSearching(false);
    }
  };

  if (loading && !summary) {
    return <LoadingState message="Inspecting PGVector storage..." />;
  }

  return (
    <div className="space-y-6">
      {error && <ErrorBanner message={error} onRetry={() => void loadSummary()} />}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Indexed Documents"
          value={summary ? String(summary.indexed_documents) : "—"}
          subtitle={`Out of ${summary?.total_documents ?? 0} uploaded PDFs`}
          icon={FileText}
          accent="blue"
        />
        <MetricCard
          title="Total Chunks"
          value={summary ? String(summary.total_chunks) : "—"}
          subtitle="LangChain text chunks persisted"
          icon={Layers}
          accent="violet"
        />
        <MetricCard
          title="Embedded Vectors"
          value={summary ? String(summary.embedded_chunks) : "—"}
          subtitle={`${summary?.embedding_dimensions ?? 768}-d (${summary?.vector_backend ?? "pgvector"})`}
          icon={Database}
          accent="emerald"
        />
        <MetricCard
          title="Embedding Model"
          value={summary?.embedding_model ?? "nomic-embed-text"}
          subtitle={`Configured LLM: ${summary?.llm_model ?? "qwen2.5:1.5b"}`}
          icon={Cpu}
          accent="blue"
        />
      </section>

      {/* Interactive Semantic Similarity Search Tester */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Semantic Vector Similarity Search
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Test PGVector cosine retrieval directly over your indexed PDF chunks
          </p>
        </div>

        <form onSubmit={(e) => void handleSearch(e)} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              required
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter a semantic query to retrieve matching chunks..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Top-K
            </label>
            <select
              value={topK}
              onChange={(e) => setTopK(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
            >
              {[1, 2, 3, 5, 8, 10].map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={searching || !query.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2 text-sm font-semibold text-white transition hover:from-blue-500 hover:to-violet-500 disabled:opacity-50"
          >
            {searching ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Searching...</span>
              </>
            ) : (
              <>
                <Search className="h-4 w-4" />
                <span>Search Vectors</span>
              </>
            )}
          </button>
        </form>

        {searchError && (
          <div className="mt-4">
            <ErrorBanner message={searchError} />
          </div>
        )}

        {searchResult && (
          <div className="mt-5 space-y-3">
            <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-slate-500 dark:text-slate-400">
              <span>Backend: {searchResult.vector_backend}</span>
              <span>•</span>
              <span>Embed: {searchResult.embedding_time_ms.toFixed(2)} ms</span>
              <span>•</span>
              <span>Retrieval: {searchResult.retrieval_time_ms.toFixed(2)} ms</span>
              <span>•</span>
              <span>Hits: {searchResult.results.length}</span>
            </div>

            {searchResult.results.length === 0 ? (
              <EmptyState
                title="No matching chunks returned"
                description="Make sure you have at least one Indexed PDF document in the Documents tab."
                icon={Search}
              />
            ) : (
              <div className="space-y-2.5">
                {searchResult.results.map((hit, idx) => (
                  <div
                    key={hit.chunk_id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-navy-800 dark:bg-navy-950/60"
                  >
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                        #{idx + 1} • {hit.document_title} • Page {hit.page_number}
                      </span>
                      <StatusBadge
                        status="indexed"
                        label={`Score ${(hit.similarity_score * 100).toFixed(1)}%`}
                      />
                    </div>
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {hit.content}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Recent Vector Chunks
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Latest chunk embeddings stored in DocumentChunk
          </p>
        </div>

        {!summary || summary.recent_chunks.length === 0 ? (
          <EmptyState
            title="No vector chunks indexed yet"
            description="Upload and index a PDF in the Documents tab to populate PGVector embeddings."
            icon={Database}
          />
        ) : (
          <div className="space-y-3">
            {summary.recent_chunks.map((chunk) => (
              <div
                key={chunk.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-navy-800 dark:bg-navy-950/60"
              >
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {chunk.document_title} • Page {chunk.page_number} • Chunk #
                    {chunk.chunk_index}
                  </span>
                  <StatusBadge
                    status={chunk.has_embedding ? "indexed" : "failed"}
                    label={chunk.has_embedding ? "768-d Vector" : "Pending"}
                  />
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {chunk.content_preview}...
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
