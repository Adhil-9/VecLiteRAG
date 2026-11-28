import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  Calendar,
  Clock,
  Cpu,
  Database,
  Gauge,
  HardDrive,
  RefreshCw,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { extractApiError } from "../api/client";
import {
  fetchPerformanceAnalytics,
  recordResourceSampleNow,
} from "../api/analyticsApi";
import { BenchmarkSection } from "../components/analytics/BenchmarkSection";
import { MetricCard } from "../components/common/MetricCard";
import { EmptyState, ErrorBanner, LoadingState } from "../components/common/PanelState";
import type {
  DateRangePreset,
  PerformanceAnalyticsResponse,
} from "../types/analytics";

const RANGE_OPTIONS: { id: DateRangePreset; label: string }[] = [
  { id: "1h", label: "1H" },
  { id: "24h", label: "24H" },
  { id: "7d", label: "7D" },
  { id: "30d", label: "30D" },
  { id: "all", label: "All" },
];

export function PerformanceAnalyticsPage() {
  const [range, setRange] = useState<DateRangePreset>("7d");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [data, setData] = useState<PerformanceAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [sampling, setSampling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(
    async (
      targetRange: DateRangePreset,
      targetStart: string,
      targetEnd: string
    ) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchPerformanceAnalytics({
          range: targetRange,
          startDate: targetStart || undefined,
          endDate: targetEnd || undefined,
        });
        setData(res);
      } catch (err) {
        setError(extractApiError(err));
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadAnalytics(range, startDate, endDate);
  }, [loadAnalytics, range, startDate, endDate]);

  const handleSampleHost = async () => {
    setSampling(true);
    setError(null);
    try {
      await recordResourceSampleNow();
      await loadAnalytics(range, startDate, endDate);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSampling(false);
    }
  };

  if (loading && !data) {
    return <LoadingState message="Aggregating performance analytics..." />;
  }

  const summary = data?.summary;

  const stageAverages =
    summary && summary.total_queries > 0
      ? [
          {
            stage: "Embedding",
            ms: summary.avg_embedding_ms ?? 0,
            color: "#3B82F6",
          },
          {
            stage: "Retrieval",
            ms: summary.avg_retrieval_ms ?? 0,
            color: "#8B5CF6",
          },
          {
            stage: "LLM Gen",
            ms: summary.avg_llm_ms ?? 0,
            color: "#10B981",
          },
        ]
      : [];

  return (
    <div className="space-y-6">
      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => void loadAnalytics(range, startDate, endDate)}
        />
      )}

      {/* Date Filter & Controls Toolbar */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Calendar className="h-3.5 w-3.5" />
            Window:
          </span>
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setStartDate("");
                setEndDate("");
                setRange(opt.id);
              }}
              className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition ${
                range === opt.id && !startDate && !endDate
                  ? "bg-blue-600 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-navy-700 dark:bg-navy-950 dark:text-slate-300 dark:hover:bg-navy-800"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            aria-label="Start date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-slate-200"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            aria-label="End date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-slate-200"
          />
          {(startDate || endDate) && (
            <button
              type="button"
              onClick={() => {
                setStartDate("");
                setEndDate("");
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 dark:border-navy-700 dark:text-slate-300 dark:hover:bg-navy-800"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            disabled={sampling}
            onClick={() => void handleSampleHost()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-1.5 text-xs font-semibold text-blue-600 transition hover:bg-blue-500/20 disabled:opacity-50 dark:text-blue-400"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${sampling ? "animate-spin" : ""}`} />
            Sample Host Now
          </button>
        </div>
      </section>

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Average Latency"
          value={
            summary?.avg_latency_ms !== null && summary?.avg_latency_ms !== undefined
              ? `${summary.avg_latency_ms.toFixed(1)} ms`
              : "No data"
          }
          subtitle={`${summary?.total_queries ?? 0} queries in selected window`}
          icon={Gauge}
          accent="blue"
        />
        <MetricCard
          title="P50 / P95 Latency"
          value={
            summary?.p50_latency_ms != null && summary?.p95_latency_ms != null
              ? `${summary.p50_latency_ms.toFixed(0)} / ${summary.p95_latency_ms.toFixed(0)} ms`
              : "No data"
          }
          subtitle="Median (P50) & tail (P95) response time"
          icon={Clock}
          accent="violet"
        />
        <MetricCard
          title="Retrieval / LLM Avg"
          value={
            summary?.avg_retrieval_ms != null && summary?.avg_llm_ms != null
              ? `${summary.avg_retrieval_ms.toFixed(1)} / ${summary.avg_llm_ms.toFixed(0)} ms`
              : "No data"
          }
          subtitle="Mean PGVector search vs Qwen 2.5 generation"
          icon={Database}
          accent="blue"
        />
        <MetricCard
          title="Cache Hit Rate"
          value={
            summary?.cache_hit_rate !== null && summary?.cache_hit_rate !== undefined
              ? `${summary.cache_hit_rate.toFixed(1)}%`
              : "No traffic"
          }
          subtitle={`${summary?.cache_hits ?? 0} hits • ${summary?.cache_misses ?? 0} misses`}
          icon={Zap}
          accent="emerald"
        />
        <MetricCard
          title="Requests / Second"
          value={`${(summary?.requests_per_second ?? 0).toFixed(3)} req/s`}
          subtitle="Observed query throughput rate"
          icon={Activity}
          accent="violet"
        />
        <MetricCard
          title="Average CPU Load"
          value={`${(summary?.avg_cpu_percent ?? 0).toFixed(1)}%`}
          subtitle={`Current live CPU: ${data?.current_resources.cpu_percent.toFixed(1) ?? "0.0"}%`}
          icon={Cpu}
          accent="blue"
        />
        <MetricCard
          title="Average RAM Usage"
          value={`${(summary?.avg_ram_percent ?? 0).toFixed(1)}%`}
          subtitle={`${data?.current_resources.ram_available_gb ?? 0} GB available`}
          icon={HardDrive}
          accent="violet"
        />
        <MetricCard
          title="Avg Embedding Time"
          value={
            summary?.avg_embedding_ms !== null && summary?.avg_embedding_ms !== undefined
              ? `${summary.avg_embedding_ms.toFixed(1)} ms`
              : "No data"
          }
          subtitle="Nomic Embed Text query vectorization"
          icon={BarChart3}
          accent="emerald"
        />
      </section>

      {/* Latency Breakdown & CPU/RAM History Charts */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              End-to-End & Stage Latency Trend
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Total, retrieval, and LLM generation latency across executed queries
            </p>
          </div>
          {data?.latency_series && data.latency_series.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={data.latency_series}
                  margin={{ top: 10, right: 16, left: -10, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148, 163, 184, 0.15)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#94A3B8", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    unit="ms"
                    tick={{ fill: "#94A3B8", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0B1120",
                      borderColor: "#1F2A44",
                      borderRadius: "0.75rem",
                      color: "#F8FAFC",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Area
                    type="monotone"
                    dataKey="total_time_ms"
                    name="Total (ms)"
                    stroke="#3B82F6"
                    fill="#3B82F6"
                    fillOpacity={0.18}
                  />
                  <Area
                    type="monotone"
                    dataKey="llm_time_ms"
                    name="LLM (ms)"
                    stroke="#8B5CF6"
                    fill="#8B5CF6"
                    fillOpacity={0.14}
                  />
                  <Area
                    type="monotone"
                    dataKey="retrieval_time_ms"
                    name="Retrieval (ms)"
                    stroke="#10B981"
                    fill="#10B981"
                    fillOpacity={0.12}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              title="No query latency data in this window"
              description="Run queries in AI Chat or widen the date filter to inspect latency trends."
              icon={Gauge}
            />
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              CPU & RAM Consumption Timeline
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Recorded host utilization samples from psutil
            </p>
          </div>
          {data?.resource_series && data.resource_series.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={data.resource_series}
                  margin={{ top: 10, right: 16, left: -10, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148, 163, 184, 0.15)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#94A3B8", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fill: "#94A3B8", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0B1120",
                      borderColor: "#1F2A44",
                      borderRadius: "0.75rem",
                      color: "#F8FAFC",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Area
                    type="monotone"
                    dataKey="cpu_percent"
                    name="CPU %"
                    stroke="#3B82F6"
                    fill="#3B82F6"
                    fillOpacity={0.18}
                  />
                  <Area
                    type="monotone"
                    dataKey="ram_percent"
                    name="RAM %"
                    stroke="#8B5CF6"
                    fill="#8B5CF6"
                    fillOpacity={0.14}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              title="No resource samples in window"
              description="Click 'Sample Host Now' to record a fresh CPU & RAM snapshot."
              icon={Cpu}
            />
          )}
        </div>
      </section>

      {/* Query Volume / Cache Hits vs Misses & Stage Averages */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Query Volume & Cache Hits vs Misses
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Stacked query counts split by Redis cache hit and miss
            </p>
          </div>
          {data?.volume_series && data.volume_series.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.volume_series}
                  margin={{ top: 10, right: 16, left: -10, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148, 163, 184, 0.15)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#94A3B8", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "#94A3B8", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0B1120",
                      borderColor: "#1F2A44",
                      borderRadius: "0.75rem",
                      color: "#F8FAFC",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar
                    dataKey="hits"
                    name="Cache Hits"
                    stackId="a"
                    fill="#10B981"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="misses"
                    name="Cache Misses"
                    stackId="a"
                    fill="#3B82F6"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              title="No query volume recorded"
              description="Query volume and cache hit/miss distribution appear once RAG queries are executed."
              icon={BarChart3}
            />
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Mean Pipeline Stage Latency
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Average time spent in Embedding, PGVector Retrieval, and Qwen 2.5 Generation
            </p>
          </div>
          {stageAverages.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stageAverages}
                  margin={{ top: 10, right: 16, left: -10, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148, 163, 184, 0.15)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="stage"
                    tick={{ fill: "#94A3B8", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    unit="ms"
                    tick={{ fill: "#94A3B8", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0B1120",
                      borderColor: "#1F2A44",
                      borderRadius: "0.75rem",
                      color: "#F8FAFC",
                      fontSize: "12px",
                    }}
                    formatter={(val: number) => [`${val.toFixed(2)} ms`, "Average"]}
                  />
                  <Bar dataKey="ms" radius={[8, 8, 0, 0]} maxBarSize={72}>
                    {stageAverages.map((entry) => (
                      <Cell key={entry.stage} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              title="No pipeline stage breakdown yet"
              description="Execute queries in AI Chat to compare embedding, retrieval, and LLM generation times."
              icon={Clock}
            />
          )}
        </div>
      </section>

      {/* Traditional RAG vs VecLiteRAG Benchmarking */}
      <BenchmarkSection />
    </div>
  );
}
