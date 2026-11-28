import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";
import type { AuthTokens } from "../types/auth";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api/v1";
const TOKEN_STORAGE_KEY = "vecliterag-auth-tokens";

let onAuthExpiredCallback: (() => void) | null = null;

export function registerAuthExpiredHandler(handler: () => void): void {
  onAuthExpiredCallback = handler;
}

export function getStoredTokens(): AuthTokens | null {
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthTokens>;
    if (parsed.access && parsed.refresh) {
      return { access: parsed.access, refresh: parsed.refresh };
    }
    return null;
  } catch {
    return null;
  }
}

export function setStoredTokens(tokens: AuthTokens): void {
  localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
}

export function clearStoredTokens(): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const tokens = getStoredTokens();
  if (tokens?.access) {
    config.headers.Authorization = `Bearer ${tokens.access}`;
  }
  return config;
});

interface RetryableRequest extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const tokens = getStoredTokens();
  if (!tokens?.refresh) return null;

  try {
    const response = await axios.post<{ access: string; refresh?: string }>(
      `${API_BASE_URL}/accounts/token/refresh/`,
      { refresh: tokens.refresh },
      { timeout: 10000 }
    );
    const updated: AuthTokens = {
      access: response.data.access,
      refresh: response.data.refresh ?? tokens.refresh,
    };
    setStoredTokens(updated);
    return updated.access;
  } catch {
    clearStoredTokens();
    onAuthExpiredCallback?.();
    return null;
  }
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequest | undefined;
    const url = originalRequest?.url ?? "";

    const isAuthEndpoint =
      url.includes("/accounts/login/") ||
      url.includes("/accounts/register/") ||
      url.includes("/accounts/token/refresh/");

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthEndpoint
    ) {
      originalRequest._retry = true;
      if (!refreshPromise) {
        refreshPromise = refreshAccessToken().finally(() => {
          refreshPromise = null;
        });
      }
      const newAccess = await refreshPromise;
      if (newAccess) {
        originalRequest.headers.Authorization = `Bearer ${newAccess}`;
        return apiClient(originalRequest);
      }
    }

    return Promise.reject(error);
  }
);

export function extractApiError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (data && typeof data === "object") {
      const record = data as Record<string, unknown>;
      if (typeof record.detail === "string") {
        return record.detail;
      }
      const fieldMessages = Object.entries(record)
        .map(([field, val]) => {
          if (Array.isArray(val) && val.length > 0) {
            return `${field}: ${String(val[0])}`;
          }
          if (typeof val === "string") {
            return `${field}: ${val}`;
          }
          return null;
        })
        .filter((item): item is string => item !== null);
      if (fieldMessages.length > 0) {
        return fieldMessages.join(" | ");
      }
    }
    if (error.code === "ECONNABORTED") {
      return "Backend request timed out. Ensure Django is running.";
    }
    if (!error.response) {
      return "Unable to reach the VecLiteRAG Django backend API.";
    }
    return `API error (${error.response.status}): ${error.message}`;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "An unexpected error occurred.";
}
