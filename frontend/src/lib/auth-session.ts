import type { TokenResponse, UserRole } from "@/types/api";

export const AUTH_STORAGE_KEY = "roadwatch_auth_session";

const DEFAULT_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export interface AuthSession {
  token: string;
  email: string;
  name: string;
  role: UserRole | string;
  expiresAt: number;
}

type Listener = () => void;

const listeners = new Set<Listener>();
let cachedRaw: string | null | undefined = undefined;
let cachedSession: AuthSession | null = null;

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function decodeJwtExpMs(token: string): number | null {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      "=",
    );
    const json =
      typeof atob === "function"
        ? atob(padded)
        : Buffer.from(padded, "base64").toString("utf-8");
    const payload = JSON.parse(json) as { exp?: unknown };
    if (typeof payload.exp === "number" && Number.isFinite(payload.exp)) {
      return payload.exp * 1000;
    }
    return null;
  } catch {
    return null;
  }
}

export function buildSessionFromTokenResponse(
  data: TokenResponse,
): AuthSession {
  const expMs =
    decodeJwtExpMs(data.access_token) ?? Date.now() + DEFAULT_SESSION_TTL_MS;
  return {
    token: data.access_token,
    email: data.user.email,
    name: data.user.full_name,
    role: data.user.role,
    expiresAt: expMs,
  };
}

function parseSession(raw: string | null): AuthSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (
      typeof parsed.token !== "string" ||
      !parsed.token ||
      typeof parsed.email !== "string" ||
      typeof parsed.name !== "string" ||
      typeof parsed.role !== "string" ||
      typeof parsed.expiresAt !== "number"
    ) {
      return null;
    }
    if (Date.now() >= parsed.expiresAt) {
      return null;
    }
    return {
      token: parsed.token,
      email: parsed.email,
      name: parsed.name,
      role: parsed.role,
      expiresAt: parsed.expiresAt,
    };
  } catch {
    return null;
  }
}

export function getAuthSnapshot(): AuthSession | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (raw === cachedRaw) {
      if (cachedSession && Date.now() >= cachedSession.expiresAt) {
        window.localStorage.removeItem(AUTH_STORAGE_KEY);
        cachedRaw = null;
        cachedSession = null;
      }
      return cachedSession;
    }

    const parsed = parseSession(raw);
    if (raw && !parsed) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
      cachedRaw = null;
      cachedSession = null;
      return null;
    }

    cachedRaw = raw;
    cachedSession = parsed;
    return cachedSession;
  } catch {
    return null;
  }
}

export function getServerAuthSnapshot(): AuthSession | null {
  return null;
}

export function setAuthSession(session: AuthSession): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(session);
    window.localStorage.setItem(AUTH_STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedSession = session;
  } catch {
    // Ignore storage quota or privacy errors
  }
  notifyListeners();
}

export function clearAuthSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
  cachedRaw = null;
  cachedSession = null;
  notifyListeners();
}

export function getAuthToken(): string | null {
  const session = getAuthSnapshot();
  return session?.token ?? null;
}

export function subscribeAuthSession(listener: Listener): () => void {
  listeners.add(listener);

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === AUTH_STORAGE_KEY) {
      cachedRaw = undefined;
      notifyListeners();
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }

  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}
