export interface UserProfile {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: "researcher" | "admin";
  created_at: string;
  updated_at: string;
}

export interface AuthTokens {
  access: string;
  refresh: string;
}

export interface AuthResponse {
  user: UserProfile;
  tokens: AuthTokens;
}

export interface LoginPayload {
  identifier: string;
  password: string;
}

export interface RegisterPayload {
  username: string;
  email: string;
  full_name: string;
  password: string;
  confirm_password: string;
}

export interface UpdateProfilePayload {
  full_name: string;
  email: string;
}
