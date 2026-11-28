import { apiClient } from "./client";
import type {
  AuthResponse,
  LoginPayload,
  RegisterPayload,
  UpdateProfilePayload,
  UserProfile,
} from "../types/auth";

export async function registerUser(
  payload: RegisterPayload
): Promise<AuthResponse> {
  const response = await apiClient.post<AuthResponse>(
    "/accounts/register/",
    payload
  );
  return response.data;
}

export async function loginUser(payload: LoginPayload): Promise<AuthResponse> {
  const response = await apiClient.post<AuthResponse>(
    "/accounts/login/",
    payload
  );
  return response.data;
}

export async function logoutUser(refreshToken: string): Promise<void> {
  await apiClient.post("/accounts/logout/", { refresh: refreshToken });
}

export async function fetchCurrentUser(): Promise<UserProfile> {
  const response = await apiClient.get<UserProfile>("/accounts/me/");
  return response.data;
}

export async function updateCurrentUser(
  payload: UpdateProfilePayload
): Promise<UserProfile> {
  const response = await apiClient.patch<UserProfile>("/accounts/me/", payload);
  return response.data;
}
