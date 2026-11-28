import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  fetchCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
  updateCurrentUser,
} from "../api/authApi";
import {
  clearStoredTokens,
  getStoredTokens,
  registerAuthExpiredHandler,
  setStoredTokens,
} from "../api/client";
import type {
  LoginPayload,
  RegisterPayload,
  UpdateProfilePayload,
  UserProfile,
} from "../types/auth";

interface AuthContextValue {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  login: (payload: LoginPayload) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (payload: UpdateProfilePayload) => Promise<UserProfile>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  useEffect(() => {
    registerAuthExpiredHandler(() => {
      setUser(null);
    });

    const bootstrapSession = async () => {
      const tokens = getStoredTokens();
      if (!tokens) {
        setIsInitializing(false);
        return;
      }
      try {
        const profile = await fetchCurrentUser();
        setUser(profile);
      } catch {
        clearStoredTokens();
        setUser(null);
      } finally {
        setIsInitializing(false);
      }
    };

    void bootstrapSession();
  }, []);

  const login = useCallback(async (payload: LoginPayload) => {
    const auth = await loginUser(payload);
    setStoredTokens(auth.tokens);
    setUser(auth.user);
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const auth = await registerUser(payload);
    setStoredTokens(auth.tokens);
    setUser(auth.user);
  }, []);

  const logout = useCallback(async () => {
    const tokens = getStoredTokens();
    try {
      if (tokens?.refresh) {
        await logoutUser(tokens.refresh);
      }
    } catch {
      // Clear local session even if token was already expired/revoked
    } finally {
      clearStoredTokens();
      setUser(null);
    }
  }, []);

  const updateProfile = useCallback(async (payload: UpdateProfilePayload) => {
    const updated = await updateCurrentUser(payload);
    setUser(updated);
    return updated;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: user !== null,
        isInitializing,
        login,
        register,
        logout,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
