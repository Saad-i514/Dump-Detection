"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { login as apiLogin, register as apiRegister } from "@/lib/api";
import {
  buildSessionFromTokenResponse,
  clearAuthSession,
  getAuthSnapshot,
  getServerAuthSnapshot,
  setAuthSession,
  subscribeAuthSession,
  type AuthSession,
} from "@/lib/auth-session";
import type { LoginRequest, RegisterRequest } from "@/types/api";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export interface AuthContextValue {
  status: AuthStatus;
  session: AuthSession | null;
  login: (payload: LoginRequest) => Promise<AuthSession>;
  register: (payload: RegisterRequest) => Promise<AuthSession>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const emptySubscribe = () => () => {};

export function AuthProvider({ children }: { children: ReactNode }) {
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const session = useSyncExternalStore(
    subscribeAuthSession,
    getAuthSnapshot,
    getServerAuthSnapshot,
  );

  const status: AuthStatus = !isHydrated
    ? "loading"
    : session
      ? "authenticated"
      : "unauthenticated";

  const login = useCallback(async (payload: LoginRequest) => {
    const response = await apiLogin(payload);
    const nextSession = buildSessionFromTokenResponse(response);
    setAuthSession(nextSession);
    return nextSession;
  }, []);

  const register = useCallback(async (payload: RegisterRequest) => {
    const response = await apiRegister(payload);
    const nextSession = buildSessionFromTokenResponse(response);
    setAuthSession(nextSession);
    return nextSession;
  }, []);

  const logout = useCallback(() => {
    clearAuthSession();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session: isHydrated ? session : null,
      login,
      register,
      logout,
    }),
    [status, isHydrated, session, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }
  return ctx;
}
