import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Me } from "@tindog/shared";
import { api, refreshSession, setAccessToken } from "../lib/api";
import { keys, queryClient } from "../lib/queryClient";
import { disconnectRealtime } from "../lib/realtime";

interface AuthState {
  me: Me | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (payload: { email: string; password: string; dogName: string; breed: string; city: string }) => Promise<void>;
  logout: () => Promise<void>;
  setMe: (me: Me) => void;
  reloadMe: () => Promise<void>;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMeState] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const setMe = useCallback((next: Me) => {
    setMeState(next);
    queryClient.setQueryData(keys.me, next);
  }, []);

  // On page load, the httpOnly refresh cookie (if any) restores the session.
  useEffect(() => {
    refreshSession()
      .then((r) => r && setMe(r.me))
      .finally(() => setLoading(false));
  }, [setMe]);

  const value = useMemo<AuthState>(
    () => ({
      me,
      loading,
      setMe,
      login: async (email, password) => {
        const r = await api.login({ email, password });
        setAccessToken(r.accessToken);
        setMe(r.me);
      },
      signup: async (payload) => {
        const r = await api.signup(payload);
        setAccessToken(r.accessToken);
        setMe(r.me);
      },
      logout: async () => {
        await api.logout().catch(() => undefined);
        setAccessToken(null);
        disconnectRealtime();
        queryClient.clear();
        setMeState(null);
      },
      reloadMe: async () => setMe(await api.me()),
    }),
    [me, loading, setMe],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
