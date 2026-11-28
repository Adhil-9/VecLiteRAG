import React, { useCallback, useEffect, useState } from "react";
import { FlaskConical, Loader2, Play, Trash2 } from "lucide-react";
import { extractApiError } from "../../api/client";
import {
  deleteBenchmark,
  fetchBenchmarks,
  runBenchmark,
} from "../../api/analyticsApi";
import { BenchmarkComparisonChart } from "../charts/BenchmarkComparisonChart";
import { EmptyState, ErrorBanner, LoadingState } from "../common/PanelState";
import { StatusBadge } from "../common/StatusBadge";
import type { BenchmarkResultRecord } from "../../types/analytics";

interface BenchmarkSectionProps {
  onBenchmarkCompleted?: () => void;
}

const DEFAULT_QUERIES = [
  "What is the main objective of this document?",
  "Summarize the key methods or architecture described.",
  "What is the main objective of this document?",
].join("\n");

export function BenchmarkSection({ onBenchmarkCompleted }: BenchmarkSectionProps) {
  const [benchmarks, setBenchmarks] = useState<BenchmarkResultRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("Traditional RAG vs VecLiteRAG Run");
  const [fixedTopK, setFixedTopK] = useState(5);
  const [queriesText, setQueriesText] = useState(DEFAULT_QUERIES);

  const loadBenchmarks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchBenchmarks();
      setBenchmarks(list);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
      }
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    void loadBenchmarks();
  }, [loadBenchmarks]);

  const handleRun = async (event: React.FormEvent) => {
    event.preventDefault();
    const queries = queriesText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    if (queries.length === 0) {
      setError("Enter at least one benchmark query.");
      return;
    }

    setRunning(true);
    setError(null);
    try {
      const created = await runBenchmark({
        name,
        queries,
        fixed_top_k: fixedTopK,
      });
      setBenchmarks((prev) => [created, ...prev]);
      setSelectedId(created.id);
      onBenchmarkCompleted?.();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setRunning(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      await deleteBenchmark(id);
      setBenchmarks((prev) => {
        const remaining = prev.filter((item) => item.id !== id);
        if (selectedId === id) {
          setSelectedId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
      onBenchmarkCompleted?.();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const activeBenchmark =
    benchmarks.find((item) => item.id === selectedId) ?? benchmarks[0] ?? null;

  return (
    <div className="space-y-6">
      {error && <ErrorBanner message={error} onRetry={() => void loadBenchmarks()} />}

      {/* Benchmark Configuration & Runner */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-500/25 bg-violet-500/10 text-violet-500">
            <FlaskConical className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Traditional RAG vs VecLiteRAG Benchmark Suite
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Executes the identical query set under Fixed Top-K (no cache/adaptive) vs
              VecLiteRAG (Adaptive Top-K + Redis cache + psutil). Repeat queries to evaluate caching.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleRun(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Benchmark Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Traditional Fixed Top-K
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={fixedTopK}
                onChange={(e) => setFixedTopK(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Test Queries (one per line)
            </label>
            <textarea
              rows={4}
              value={queriesText}
              onChange={(e) => setQueriesText(e.target.value)}
              disabled={running}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={running}
            className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:from-blue-500 hover:to-violet-500 disabled:opacity-60"
          >
            {running ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Running Live Comparative Benchmark...</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                <span>Run Comparative Benchmark</span>
              </>
            )}
          </button>
        </form>
      </section>

      {/* Saved Runs Selector + Results */}
      {loading && benchmarks.length === 0 ? (
        <LoadingState message="Loading benchmark runs..." />
      ) : !activeBenchmark ? (
        <EmptyState
          title="No benchmark results recorded yet"
          description="Upload and index a PDF in Documents, then run a live comparison above to record actual Traditional RAG vs VecLiteRAG metrics."
          icon={FlaskConical}
        />
      ) : (
        <div className="space-y-6">
          {/* Saved Run Selector Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {benchmarks.map((run) => (
              <div
                key={run.id}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition ${
                  run.id === activeBenchmark.id
                    ? "border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-300"
                    : "border-slate-200 bg-white text-slate-600 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-300"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(run.id)}
                  className="font-medium"
                >
                  {run.name} ({run.total_runs_per_mode}q)
                </button>
                <button
                  type="button"
                  aria-label="Delete benchmark"
                  onClick={() => void handleDelete(run.id)}
                  className="text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* Side-by-Side Comparison Matrix */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {activeBenchmark.name}
                </h3>
                <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {activeBenchmark.total_runs_per_mode} queries • Fixed K=
                  {activeBenchmark.fixed_top_k} • LLM: {activeBenchmark.llm_model}
                </p>
              </div>
              <StatusBadge status="healthy" label="Measured Data Only" />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-navy-800 dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-semibold">Metric</th>
                    <th className="py-2.5 pr-4 font-semibold">Traditional RAG</th>
                    <th className="py-2.5 font-semibold text-blue-500">VecLiteRAG</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono dark:divide-navy-800/70">
                  <tr>
                    <td className="py-2.5 pr-4 font-sans font-medium">Average Latency</td>
                    <td className="py-2.5 pr-4">
                      {activeBenchmark.traditional_avg_latency_ms.toFixed(2)} ms
                    </td>
                    <td className="py-2.5 font-semibold text-blue-600 dark:text-blue-400">
                      {activeBenchmark.veclite_avg_latency_ms.toFixed(2)} ms
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-sans font-medium">P95 Latency</td>
                    <td className="py-2.5 pr-4">
                      {activeBenchmark.traditional_p95_latency_ms.toFixed(2)} ms
                    </td>
                    <td className="py-2.5 font-semibold text-blue-600 dark:text-blue-400">
                      {activeBenchmark.veclite_p95_latency_ms.toFixed(2)} ms
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-sans font-medium">Avg CPU Usage</td>
                    <td className="py-2.5 pr-4">
                      {activeBenchmark.traditional_avg_cpu_percent.toFixed(1)}%
                    </td>
                    <td className="py-2.5">
                      {activeBenchmark.veclite_avg_cpu_percent.toFixed(1)}%
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-sans font-medium">Avg RAM Usage</td>
                    <td className="py-2.5 pr-4">
                      {activeBenchmark.traditional_avg_ram_percent.toFixed(1)}%
                    </td>
                    <td className="py-2.5">
                      {activeBenchmark.veclite_avg_ram_percent.toFixed(1)}%
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-sans font-medium">Cache Hit Rate</td>
                    <td className="py-2.5 pr-4">
                      {activeBenchmark.traditional_cache_hit_rate.toFixed(1)}%
                    </td>
                    <td className="py-2.5 font-semibold text-emerald-600 dark:text-emerald-400">
                      {activeBenchmark.veclite_cache_hit_rate.toFixed(1)}%
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-sans font-medium">
                      Retrieval Quality (Mean Similarity / Sources)
                    </td>
                    <td className="py-2.5 pr-4">
                      {activeBenchmark.traditional_avg_similarity !== null
                        ? `${(activeBenchmark.traditional_avg_similarity * 100).toFixed(1)}%`
                        : "—"}{" "}
                      ({activeBenchmark.traditional_avg_sources} src)
                    </td>
                    <td className="py-2.5">
                      {activeBenchmark.veclite_avg_similarity !== null
                        ? `${(activeBenchmark.veclite_avg_similarity * 100).toFixed(1)}%`
                        : "—"}{" "}
                      ({activeBenchmark.veclite_avg_sources} src)
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* Charts */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
              <h4 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
                Latency Comparison (Avg & P95)
              </h4>
              <BenchmarkComparisonChart benchmark={activeBenchmark} mode="latency" />
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
              <h4 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
                Resource & Cache Comparison
              </h4>
              <BenchmarkComparisonChart benchmark={activeBenchmark} mode="resources" />
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
