import type { ResourceSnapshot } from "./system";

export interface OptimizerPolicy {
  adaptive_enabled: boolean;
  cache_enabled: boolean;
  normal_top_k: number;
  moderate_top_k: number;
  high_top_k: number;
  cpu_moderate_threshold: number;
  cpu_high_threshold: number;
  latency_moderate_threshold_ms: number;
  latency_high_threshold_ms: number;
  cache_ttl_seconds: number;
  last_applied_top_k: number;
  updated_at: string;
}

export interface OptimizationLogRecord {
  id: string;
  previous_top_k: number;
  new_top_k: number;
  load_tier: "normal" | "moderate" | "high" | "fixed";
  reason: string;
  cpu_percent: number;
  ram_percent: number;
  recent_avg_latency_ms: number | null;
  created_at: string;
}

export interface CacheStats {
  redis: {
    connected: boolean;
    url: string;
    error: string | null;
  };
  cached_entries: number;
  redis_hits: number;
  redis_misses: number;
  query_hits: number;
  query_misses: number;
  hit_rate_percent: number | null;
}

export interface OptimizerStateResponse {
  policy: OptimizerPolicy;
  resources: ResourceSnapshot;
  recent_avg_latency_ms: number | null;
  cache: CacheStats;
  logs: OptimizationLogRecord[];
}

export interface AdaptiveDecisionResponse {
  top_k: number;
  previous_top_k: number;
  load_tier: string;
  reason: string;
  cpu_percent: number;
  ram_percent: number;
  recent_avg_latency_ms: number | null;
  changed: boolean;
}
