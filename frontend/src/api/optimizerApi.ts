import { apiClient } from "./client";
import type {
  AdaptiveDecisionResponse,
  OptimizerPolicy,
  OptimizerStateResponse,
} from "../types/optimizer";

export async function fetchOptimizerState(): Promise<OptimizerStateResponse> {
  const response = await apiClient.get<OptimizerStateResponse>("/optimizer/state/");
  return response.data;
}

export async function updateOptimizerPolicy(
  payload: Partial<Omit<OptimizerPolicy, "last_applied_top_k" | "updated_at">>
): Promise<OptimizerPolicy> {
  const response = await apiClient.patch<OptimizerPolicy>("/optimizer/policy/", payload);
  return response.data;
}

export async function evaluateOptimizerNow(): Promise<AdaptiveDecisionResponse> {
  const response = await apiClient.post<AdaptiveDecisionResponse>("/optimizer/evaluate/");
  return response.data;
}

export async function invalidateOptimizerCache(): Promise<{
  detail: string;
  cleared_keys: number;
}> {
  const response = await apiClient.post<{ detail: string; cleared_keys: number }>(
    "/optimizer/cache/invalidate/"
  );
  return response.data;
}
