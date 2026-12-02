import {
  Activity,
  Cpu,
  Database,
  FileText,
  Gauge,
  HardDrive,
  Layers,
  MessageSquare,
  Server,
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
import { BenchmarkComparisonChart } from "../components/charts/BenchmarkComparisonChart";
import { MetricCard } from "../components/common/MetricCard";
import { EmptyState, ErrorBanner, LoadingState } from "../components/common/PanelState";
import { StatusBadge } from "../components/common/StatusBadge";
import type { HealthResponse, NavSectionId, OverviewMetrics } from "../types/system";

interface OverviewPageProps {
  health: HealthResponse | null;
  overview: OverviewMetrics | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onNavigate?: (section: NavSectionId) => void;
}

export function OverviewPage({
  health,
  overview,
  loading,
  error,
  onRetry,
  onNavigate,
}: OverviewPageProps) {
  if (loading && !overview && !health) {
    return <LoadingState message="Connecting to VecLiteRAG Django backend..." />;
  }

  const resources = overview?.resources ?? health?.resources;

  const resourceChartData = resources
    ? [
        { name: "CPU Usage", value: resources.cpu_percent, color: "#3B82F6" },
        { name: "RAM Usage", value: resources.ram_percent, color: "#8B5CF6" },
      ]
    : [];

  const cacheBreakdownData =
    overview?.cache_breakdown &&
    overview.cache_breakdown.hits + overview.cache_breakdown.misses > 0
      ? [
          {
            name: "Cache Hits",
            count: overview.cache_breakdown.hits,
            color: "#10B981",
          },
          {
            name: "Cache Misses",
            count: overview.cache_breakdown.misses,
            color: "#3B82F6",
          },
        ]
      : [];

  return (
    <div className="space-y-6">
      {error && (
        <ErrorBanner
          title="Backend Connection Notice"
          message={error}
          onRetry={onRetry}
        />
      )}

      {/* Top Hero Banner */}
      <section className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-slate-50 to-blue-50/60 p-6 shadow-sm dark:border-navy-700/80 dark:from-navy-900 dark:via-navy-900 dark:to-blue-950/30">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/25 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-600 dark:text-blue-400">
              <Zap className="h-3.5 w-3.5" />
              Adaptive Latency-Aware RAG Framework
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
              VecLiteRAG System Overview
            </h2>
            <p className="max-w-2xl text-sm text-slate-600 dark:text-slate-400">
              Real-time operational telemetry across PDF ingestion, PGVector similarity retrieval,
              Ollama Qwen 2.5 inference, Redis caching, and adaptive Top-K optimization.
            </p>
            {onNavigate && (
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate("chat")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:from-blue-500 hover:to-violet-500"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  Open AI Chat
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("documents")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-200 dark:hover:bg-navy-700"
                >
                  <FileText className="h-3.5 w-3.5 text-blue-500" />
                  Upload PDF
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("analytics")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-200 dark:hover:bg-navy-700"
                >
                  <Activity className="h-3.5 w-3.5 text-violet-500" />
                  Run Benchmark
                </button>
              </div>
            )}
          </div>

          {health && (
            <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
              <StatusBadge status={health.status} label={`Backend ${health.status}`} />
              <span className="rounded-full border border-slate-200 bg-white px-3 py-1 font-mono text-xs text-slate-600 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-300">
                Active Top-K: {overview?.active_top_k ?? 5}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Primary KPI Grid — strictly backed by live API data */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          title="Total Documents"
          value={overview ? String(overview.total_documents) : "—"}
          subtitle="Uploaded PDF documents in your corpus"
          icon={FileText}
          accent="blue"
          loading={loading && !overview}
        />
        <MetricCard
          title="Total Queries"
          value={overview ? String(overview.total_queries) : "—"}
          subtitle="Executed RAG and cached queries"
          icon={MessageSquare}
          accent="violet"
          loading={loading && !overview}
        />
        <MetricCard
          title="Average Response Latency"
          value={
            overview?.avg_latency_ms !== null && overview?.avg_latency_ms !== undefined
              ? `${overview.avg_latency_ms.toFixed(1)} ms`
              : "No queries yet"
          }
          subtitle="End-to-end RAG latency measured via perf_counter"
          icon={Gauge}
          accent="blue"
          loading={loading && !overview}
        />
        <MetricCard
          title="Cache Hit Rate"
          value={
            overview?.cache_hit_rate !== null && overview?.cache_hit_rate !== undefined
              ? `${overview.cache_hit_rate.toFixed(1)}%`
              : "No cache traffic"
          }
          subtitle="Redis query cache hit efficiency"
          icon={Layers}
          accent="emerald"
          loading={loading && !overview}
        />
        <MetricCard
          title="CPU Utilization"
          value={resources ? `${resources.cpu_percent.toFixed(1)}%` : "—"}
          subtitle={
            resources
              ? `Live psutil telemetry across ${resources.cpu_count} logical cores`
              : "Awaiting host telemetry"
          }
          icon={Cpu}
          accent="blue"
          loading={loading && !resources}
        />
        <MetricCard
          title="RAM Consumption"
          value={resources ? `${resources.ram_percent.toFixed(1)}%` : "—"}
          subtitle={
            resources
              ? `${resources.ram_used_gb} GB used of ${resources.ram_total_gb} GB (${resources.ram_available_gb} GB free)`
              : "Awaiting host telemetry"
          }
          icon={HardDrive}
          accent="violet"
          loading={loading && !resources}
        />
      </section>

      {/* Live Resource Chart + Backend Runtime Card */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Live Host Resource Utilization
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real-time CPU and RAM telemetry sampled from backend psutil
              </p>
            </div>
            <Activity className="h-4 w-4 text-blue-500" />
          </div>

          {resourceChartData.length > 0 ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={resourceChartData}
                  margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148, 163, 184, 0.15)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: "#94A3B8", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fill: "#94A3B8", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(59, 130, 246, 0.08)" }}
                    contentStyle={{
                      backgroundColor: "#0B1120",
                      borderColor: "#1F2A44",
                      borderRadius: "0.75rem",
                      color: "#F8FAFC",
                      fontSize: "12px",
                    }}
                    formatter={(val: number) => [`${val.toFixed(1)}%`, "Utilization"]}
                  />
                  <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={72}>
                    {resourceChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              title="No resource telemetry available"
              description="Start the Django backend API to stream live psutil CPU and memory utilization."
              icon={Cpu}
            />
          )}
        </div>

        {/* Backend Runtime & Module Registry */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Backend Architecture & Runtime
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Verified Django REST API status and modular apps
              </p>
            </div>
            <Server className="h-4 w-4 text-violet-500" />
          </div>

          {health ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-navy-800 dark:bg-navy-950/60">
                  <p className="text-slate-500 dark:text-slate-400">Python Runtime</p>
                  <p className="mt-1 font-mono font-semibold text-slate-900 dark:text-white">
                    v{health.runtime.python_version}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-navy-800 dark:bg-navy-950/60">
                  <p className="text-slate-500 dark:text-slate-400">Django Framework</p>
                  <p className="mt-1 font-mono font-semibold text-slate-900 dark:text-white">
                    v{health.runtime.django_version}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-navy-800 dark:bg-navy-950/60">
                  <p className="text-slate-500 dark:text-slate-400">Database Engine</p>
                  <p className="mt-1 font-mono font-semibold capitalize text-slate-900 dark:text-white">
                    {health.runtime.database_engine}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-navy-800 dark:bg-navy-950/60">
                  <p className="text-slate-500 dark:text-slate-400">PGVector & DB</p>
                  <p className="mt-1 font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    {health.runtime.database_connected
                      ? health.runtime.pgvector_enabled
                        ? "Connected (PGVector)"
                        : "Connected"
                      : "Disconnected"}
                  </p>
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  Registered Django Domain Apps
                </p>
                <div className="flex flex-wrap gap-2">
                  {health.modules.map((mod) => (
                    <span
                      key={mod}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs text-slate-700 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-300"
                    >
                      {mod}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <EmptyState
              title="Backend runtime unavailable"
              description="Unable to load backend runtime details from /api/v1/health/."
              icon={Database}
            />
          )}
        </div>
      </section>

      {/* Real Latency & Cache Charts from QueryMetric */}
      <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Query Response Latency Trend
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real per-query total, retrieval, and LLM latency (ms)
              </p>
            </div>
            <Gauge className="h-4 w-4 text-blue-500" />
          </div>
          {overview?.timeseries && overview.timeseries.length > 0 ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={overview.timeseries}
                  margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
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
                    dataKey="retrieval_time_ms"
                    name="Retrieval (ms)"
                    stroke="#8B5CF6"
                    fill="#8B5CF6"
                    fillOpacity={0.14}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              title="No query latency samples yet"
              description="Run queries in AI Chat to record real embedding, retrieval, and LLM response times."
              icon={Gauge}
            />
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Host CPU & RAM Monitoring History
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Timestamped psutil snapshots recorded on backend activity
              </p>
            </div>
            <Cpu className="h-4 w-4 text-violet-500" />
          </div>
          {overview?.resource_history && overview.resource_history.length > 0 ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={overview.resource_history}
                  margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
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
              title="No resource history recorded yet"
              description="CPU and RAM samples accumulate automatically as requests are served."
              icon={Cpu}
            />
          )}
        </div>
      </section>

      {/* Cache Hits vs Misses & Benchmark Readiness */}
      <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Redis Cache Hits vs Misses
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real query volume split across cached vs uncached RAG runs
              </p>
            </div>
            <Layers className="h-4 w-4 text-emerald-500" />
          </div>
          {cacheBreakdownData.length > 0 ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={cacheBreakdownData}
                  margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148, 163, 184, 0.15)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: "#94A3B8", fontSize: 12 }}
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
                  <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={72}>
                    {cacheBreakdownData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              title="No cache hits or misses yet"
              description="Submit questions in AI Chat to track Redis cache hits vs misses."
              icon={Layers}
            />
          )}
        </div>

        {overview?.latest_benchmark ? (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Traditional RAG vs VecLiteRAG ({overview.latest_benchmark.name})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Measured average & P95 latency across {overview.latest_benchmark.total_runs_per_mode} queries
                </p>
              </div>
              <Zap className="h-4 w-4 text-blue-500" />
            </div>
            <BenchmarkComparisonChart
              benchmark={overview.latest_benchmark}
              mode="latency"
            />
          </div>
        ) : (
          <EmptyState
            title="Traditional RAG vs VecLiteRAG Benchmark"
            description="Run a comparative benchmark in Performance Analytics to view side-by-side latency, CPU/RAM, and cache hit results."
            icon={Zap}
          />
        )}
      </section>
    </div>
  );
}
