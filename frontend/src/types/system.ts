import type { BenchmarkResultRecord } from "./analytics";

export type NavSectionId =
  | "overview"
  | "chat"
  | "documents"
  | "vector-db"
  | "analytics"
  | "optimizer"
  | "history"
  | "settings";

export interface ResourceSnapshot {
  cpu_percent: number;
  ram_percent: number;
  ram_used_gb: number;
  ram_total_gb: number;
  ram_available_gb: number;
  cpu_count: number;
}

export interface HealthResponse {
  status: "healthy" | "degraded";
  service: string;
  phase: string;
  timestamp: string;
  runtime: {
    python_version: string;
    django_version: string;
    database_engine: string;
    database_connected: boolean;
    pgvector_enabled?: boolean;
  };
  modules: string[];
  resources: ResourceSnapshot;
}

export interface OverviewTimeseriesPoint {
  label: string;
  total_time_ms: number;
  retrieval_time_ms: number;
  llm_time_ms: number;
  cache_hit: boolean;
  top_k_used: number;
}

export interface ResourceHistoryPoint {
  label: string;
  cpu_percent: number;
  ram_percent: number;
  ram_available_gb: number;
}

export interface OverviewMetrics {
  total_documents: number;
  total_queries: number;
  avg_latency_ms: number | null;
  cache_hit_rate: number | null;
  active_top_k: number;
  resources: ResourceSnapshot;
  timeseries: OverviewTimeseriesPoint[];
  resource_history?: ResourceHistoryPoint[];
  cache_breakdown?: {
    hits: number;
    misses: number;
  };
  latest_benchmark?: BenchmarkResultRecord | null;
  data_status: string;
}

export interface ModuleStatusResponse {
  module: string;
  status: string;
  target_phase: number;
  summary: string;
  capabilities: string[];
  timestamp: string;
  thresholds?: Record<string, number>;
  resources?: ResourceSnapshot;
}
