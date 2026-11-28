import type { ResourceSnapshot } from "./system";

export type DateRangePreset = "1h" | "24h" | "7d" | "30d" | "all";

export interface PerformanceSummary {
  total_queries: number;
  cache_hits: number;
  cache_misses: number;
  cache_hit_rate: number | null;
  avg_latency_ms: number | null;
  p50_latency_ms: number | null;
  p95_latency_ms: number | null;
  avg_embedding_ms: number | null;
  avg_retrieval_ms: number | null;
  avg_llm_ms: number | null;
  requests_per_second: number;
  avg_cpu_percent: number;
  avg_ram_percent: number;
}

export interface LatencySeriesPoint {
  label: string;
  timestamp: string;
  total_time_ms: number;
  embedding_time_ms: number;
  retrieval_time_ms: number;
  llm_time_ms: number;
  top_k_used: number;
  cache_hit: boolean;
  cpu_percent: number;
  ram_percent: number;
}

export interface ResourceSeriesPoint {
  label: string;
  timestamp: string;
  cpu_percent: number;
  ram_percent: number;
  ram_available_gb: number;
}

export interface VolumeSeriesPoint {
  label: string;
  total: number;
  hits: number;
  misses: number;
}

export interface PerformanceAnalyticsResponse {
  range: string;
  summary: PerformanceSummary;
  current_resources: ResourceSnapshot;
  latency_series: LatencySeriesPoint[];
  resource_series: ResourceSeriesPoint[];
  volume_series: VolumeSeriesPoint[];
}

export interface BenchmarkModeRun {
  query: string;
  latency_ms: number;
  cpu_percent: number;
  ram_percent: number;
  cache_hit: boolean;
  top_k: number;
  source_count: number;
  avg_similarity: number | null;
}

export interface BenchmarkResultRecord {
  id: string;
  name: string;
  queries_tested: string[];
  total_runs_per_mode: number;
  fixed_top_k: number;
  llm_model: string;
  embedding_model: string;
  traditional_avg_latency_ms: number;
  traditional_p95_latency_ms: number;
  traditional_avg_cpu_percent: number;
  traditional_avg_ram_percent: number;
  traditional_cache_hit_rate: number;
  traditional_avg_similarity: number | null;
  traditional_avg_sources: number;
  veclite_avg_latency_ms: number;
  veclite_p95_latency_ms: number;
  veclite_avg_cpu_percent: number;
  veclite_avg_ram_percent: number;
  veclite_cache_hit_rate: number;
  veclite_avg_similarity: number | null;
  veclite_avg_sources: number;
  per_query_details: {
    index: number;
    query: string;
    traditional: BenchmarkModeRun;
    vecliterag: BenchmarkModeRun;
  }[];
  created_at: string;
}

export interface RunBenchmarkPayload {
  name: string;
  queries: string[];
  fixed_top_k: number;
}
