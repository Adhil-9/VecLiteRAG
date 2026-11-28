import { apiClient } from "./client";
import type {
  BenchmarkResultRecord,
  DateRangePreset,
  PerformanceAnalyticsResponse,
  RunBenchmarkPayload,
} from "../types/analytics";
import type { ResourceSnapshot } from "../types/system";

export async function fetchPerformanceAnalytics(params: {
  range: DateRangePreset;
  startDate?: string;
  endDate?: string;
}): Promise<PerformanceAnalyticsResponse> {
  const query: Record<string, string> = { range: params.range };
  if (params.startDate) query.start_date = params.startDate;
  if (params.endDate) query.end_date = params.endDate;

  const response = await apiClient.get<PerformanceAnalyticsResponse>(
    "/analytics/summary/",
    { params: query }
  );
  return response.data;
}

export async function recordResourceSampleNow(): Promise<ResourceSnapshot> {
  const response = await apiClient.post<ResourceSnapshot>("/analytics/resources/");
  return response.data;
}

export async function fetchBenchmarks(): Promise<BenchmarkResultRecord[]> {
  const response = await apiClient.get<BenchmarkResultRecord[]>(
    "/analytics/benchmarks/"
  );
  return response.data;
}

export async function runBenchmark(
  payload: RunBenchmarkPayload
): Promise<BenchmarkResultRecord> {
  const response = await apiClient.post<BenchmarkResultRecord>(
    "/analytics/benchmarks/",
    payload,
    { timeout: 300000 }
  );
  return response.data;
}

export async function deleteBenchmark(benchmarkId: string): Promise<void> {
  await apiClient.delete(`/analytics/benchmarks/${benchmarkId}/`);
}
