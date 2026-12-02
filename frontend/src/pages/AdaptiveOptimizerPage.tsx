import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Cpu,
  Database,
  Layers,
  Play,
  RefreshCw,
  Save,
  Trash2,
  Zap,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { extractApiError } from "../api/client";
import {
  evaluateOptimizerNow,
  fetchOptimizerState,
  invalidateOptimizerCache,
  updateOptimizerPolicy,
} from "../api/optimizerApi";
import { MetricCard } from "../components/common/MetricCard";
import { EmptyState, ErrorBanner, LoadingState } from "../components/common/PanelState";
import { StatusBadge } from "../components/common/StatusBadge";
import type { OptimizerPolicy, OptimizerStateResponse } from "../types/optimizer";

export function AdaptiveOptimizerPage() {
  const [state, setState] = useState<OptimizerStateResponse | null>(null);
  const [formPolicy, setFormPolicy] = useState<OptimizerPolicy | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadState = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOptimizerState();
      setState(data);
      setFormPolicy(data.policy);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const handleSavePolicy = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!formPolicy) return;
    setSaving(true);
    setError(null);
    setBannerMsg(null);
    try {
      const updated = await updateOptimizerPolicy({
        adaptive_enabled: formPolicy.adaptive_enabled,
        cache_enabled: formPolicy.cache_enabled,
        normal_top_k: formPolicy.normal_top_k,
        moderate_top_k: formPolicy.moderate_top_k,
        high_top_k: formPolicy.high_top_k,
        cpu_moderate_threshold: formPolicy.cpu_moderate_threshold,
        cpu_high_threshold: formPolicy.cpu_high_threshold,
        latency_moderate_threshold_ms: formPolicy.latency_moderate_threshold_ms,
        latency_high_threshold_ms: formPolicy.latency_high_threshold_ms,
        cache_ttl_seconds: formPolicy.cache_ttl_seconds,
      });
      setFormPolicy(updated);
      setBannerMsg("Adaptive optimizer thresholds saved.");
      await loadState();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleEvaluate = async () => {
    setEvaluating(true);
    setError(null);
    setBannerMsg(null);
    try {
      const decision = await evaluateOptimizerNow();
      setBannerMsg(
        `Evaluated Top-K=${decision.top_k} (${decision.load_tier}): ${decision.reason}`
      );
      await loadState();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setEvaluating(false);
    }
  };

  const handleClearCache = async () => {
    setClearing(true);
    setError(null);
    setBannerMsg(null);
    try {
      const res = await invalidateOptimizerCache();
      setBannerMsg(`${res.detail} (${res.cleared_keys} keys cleared).`);
      await loadState();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setClearing(false);
    }
  };

  if (loading && !state) {
    return <LoadingState message="Loading Adaptive Optimizer state..." />;
  }

  const cache = state?.cache;
  const adaptationChartData =
    state?.logs && state.logs.length > 0
      ? [...state.logs]
          .slice(0, 15)
          .reverse()
          .map((log, idx) => ({
            step: `#${idx + 1}`,
            topK: log.new_top_k,
            cpu: log.cpu_percent,
          }))
      : [];

  return (
    <div className="space-y-6">
      {error && <ErrorBanner message={error} onRetry={() => void loadState()} />}

      {bannerMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{bannerMsg}</span>
        </div>
      )}

      {/* KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Active Top-K"
          value={state ? String(state.policy.last_applied_top_k) : "—"}
          subtitle={
            state?.policy.adaptive_enabled
              ? `Adaptive (${state.policy.normal_top_k} / ${state.policy.moderate_top_k} / ${state.policy.high_top_k})`
              : "Fixed baseline mode"
          }
          icon={Layers}
          accent="violet"
        />
        <MetricCard
          title="Redis Cache Status"
          value={cache?.redis.connected ? "Connected" : "Offline"}
          subtitle={`${cache?.cached_entries ?? 0} active keys • TTL ${state?.policy.cache_ttl_seconds ?? 3600}s`}
          icon={Database}
          accent={cache?.redis.connected ? "emerald" : "slate"}
        />
        <MetricCard
          title="Cache Hit Rate"
          value={
            cache?.hit_rate_percent !== null && cache?.hit_rate_percent !== undefined
              ? `${cache.hit_rate_percent.toFixed(1)}%`
              : "No traffic"
          }
          subtitle={`${cache?.query_hits ?? 0} hits / ${cache?.query_misses ?? 0} misses`}
          icon={Zap}
          accent="blue"
        />
        <MetricCard
          title="Live Host CPU"
          value={state ? `${state.resources.cpu_percent.toFixed(1)}%` : "—"}
          subtitle={
            state?.recent_avg_latency_ms !== null &&
            state?.recent_avg_latency_ms !== undefined
              ? `Recent avg latency: ${state.recent_avg_latency_ms.toFixed(1)} ms`
              : "No uncached latency samples yet"
          }
          icon={Cpu}
          accent="blue"
        />
      </section>

      {/* Policy Controls & Thresholds */}
      {formPolicy && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
          <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Adaptive Top-K & Redis Cache Policy
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Configure load-aware Top-K tiers and Redis TTL thresholds
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleEvaluate()}
                disabled={evaluating}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-1.5 text-xs font-semibold text-blue-600 transition hover:bg-blue-500/20 disabled:opacity-50 dark:text-blue-400"
              >
                <Play className="h-3.5 w-3.5" />
                {evaluating ? "Evaluating..." : "Evaluate Top-K Now"}
              </button>
              <button
                type="button"
                onClick={() => void handleClearCache()}
                disabled={clearing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {clearing ? "Clearing..." : "Invalidate Cache"}
              </button>
            </div>
          </div>

          <form onSubmit={(e) => void handleSavePolicy(e)} className="space-y-5">
            <div className="flex flex-wrap gap-6">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={formPolicy.adaptive_enabled}
                  onChange={(e) =>
                    setFormPolicy({ ...formPolicy, adaptive_enabled: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                Adaptive Top-K Enabled
              </label>

              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={formPolicy.cache_enabled}
                  onChange={(e) =>
                    setFormPolicy({ ...formPolicy, cache_enabled: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                Redis Query Caching Enabled
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                  Normal Load Top-K
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={formPolicy.normal_top_k}
                  onChange={(e) =>
                    setFormPolicy({ ...formPolicy, normal_top_k: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                  Moderate Load Top-K
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={formPolicy.moderate_top_k}
                  onChange={(e) =>
                    setFormPolicy({ ...formPolicy, moderate_top_k: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                  High Load Top-K
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={formPolicy.high_top_k}
                  onChange={(e) =>
                    setFormPolicy({ ...formPolicy, high_top_k: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                  Cache TTL (seconds)
                </label>
                <input
                  type="number"
                  min={60}
                  value={formPolicy.cache_ttl_seconds}
                  onChange={(e) =>
                    setFormPolicy({
                      ...formPolicy,
                      cache_ttl_seconds: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                  CPU Moderate (%)
                </label>
                <input
                  type="number"
                  step="1"
                  value={formPolicy.cpu_moderate_threshold}
                  onChange={(e) =>
                    setFormPolicy({
                      ...formPolicy,
                      cpu_moderate_threshold: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                  CPU High (%)
                </label>
                <input
                  type="number"
                  step="1"
                  value={formPolicy.cpu_high_threshold}
                  onChange={(e) =>
                    setFormPolicy({
                      ...formPolicy,
                      cpu_high_threshold: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                  Latency Moderate (ms)
                </label>
                <input
                  type="number"
                  step="50"
                  value={formPolicy.latency_moderate_threshold_ms}
                  onChange={(e) =>
                    setFormPolicy({
                      ...formPolicy,
                      latency_moderate_threshold_ms: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                  Latency High (ms)
                </label>
                <input
                  type="number"
                  step="50"
                  value={formPolicy.latency_high_threshold_ms}
                  onChange={(e) =>
                    setFormPolicy({
                      ...formPolicy,
                      latency_high_threshold_ms: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-navy-700 dark:bg-navy-950 dark:text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white transition hover:from-blue-500 hover:to-violet-500 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Saving Policy..." : "Save Optimizer Policy"}
            </button>
          </form>
        </section>
      )}

      {/* Adaptive Top-K vs CPU Chart */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
        <div className="mb-4">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Adaptive Top-K vs Host CPU Load
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Visualizing how rule-based Top-K scales (5 / 3 / 2) against host CPU%
          </p>
        </div>
        {adaptationChartData.length > 0 ? (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={adaptationChartData}
                margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(148, 163, 184, 0.15)"
                  vertical={false}
                />
                <XAxis
                  dataKey="step"
                  tick={{ fill: "#94A3B8", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  domain={[0, 10]}
                  tick={{ fill: "#94A3B8", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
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
                <Bar
                  yAxisId="left"
                  dataKey="topK"
                  name="Selected Top-K"
                  fill="#8B5CF6"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  yAxisId="right"
                  dataKey="cpu"
                  name="CPU %"
                  fill="#3B82F6"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyState
            title="No Top-K adaptation history yet"
            description="Run queries or evaluate Top-K to chart adaptation behavior against CPU load."
            icon={Activity}
          />
        )}
      </section>

      {/* Optimization Logs */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-navy-700/80 dark:bg-navy-900/90">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Optimization Decision Logs
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Recorded Top-K adjustments triggered by CPU utilization and response latency
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadState()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 dark:border-navy-700 dark:text-slate-300 dark:hover:bg-navy-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {!state || state.logs.length === 0 ? (
          <EmptyState
            title="No optimization events logged yet"
            description="Run queries in AI Chat or click 'Evaluate Top-K Now' to record adaptive optimization decisions."
            icon={Activity}
          />
        ) : (
          <div className="space-y-2.5">
            {state.logs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-navy-800 dark:bg-navy-950/60"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-xs font-semibold text-slate-900 dark:text-white">
                    <span>
                      Top-K: {log.previous_top_k} → {log.new_top_k}
                    </span>
                    <StatusBadge
                      status={
                        log.load_tier === "high"
                          ? "offline"
                          : log.load_tier === "moderate"
                          ? "degraded"
                          : "indexed"
                      }
                      label={`${log.load_tier} load`}
                    />
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    CPU {log.cpu_percent.toFixed(1)}% • RAM {log.ram_percent.toFixed(1)}%
                    {log.recent_avg_latency_ms !== null
                      ? ` • Latency ${log.recent_avg_latency_ms.toFixed(1)} ms`
                      : ""}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {log.reason}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
