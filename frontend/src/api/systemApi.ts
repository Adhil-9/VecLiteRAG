import { apiClient } from "./client";
import type {
  HealthResponse,
  ModuleStatusResponse,
  OverviewMetrics,
} from "../types/system";

export async function fetchHealth(): Promise<HealthResponse> {
  const response = await apiClient.get<HealthResponse>("/health/");
  return response.data;
}

export async function fetchOverviewMetrics(): Promise<OverviewMetrics> {
  const response = await apiClient.get<OverviewMetrics>("/analytics/overview/");
  return response.data;
}

export async function fetchModuleStatus(
  endpointPrefix: string
): Promise<ModuleStatusResponse> {
  const response = await apiClient.get<ModuleStatusResponse>(
    `/${endpointPrefix}/status/`
  );
  return response.data;
}
