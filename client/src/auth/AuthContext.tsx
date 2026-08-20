import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, clearToken, getToken, setToken, type Dog } from "../api";

interface AuthState {
  email: string | null;
  dog: Dog | null;
  loading: boolean;
  isAuthed: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (payload: { email: string; password: string; dogName: string; breed: string; city: string }) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
  setDog: (dog: Dog) => void;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [email, setEmail] = useState<string | null>(null);
  const [dog, setDogState] = useState<Dog | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadMe() {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    try {
      const me = await api.me();
      setEmail(me.email);
      setDogState(me.dog);
    } catch {
      clearToken();
      setEmail(null);
      setDogState(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMe();
  }, []);

  async function login(e: string, password: string) {
    const res = await api.login({ email: e, password });
    setToken(res.token);
    await loadMe();
  }

  async function signup(payload: { email: string; password: string; dogName: string; breed: string; city: string }) {
    const res = await api.signup(payload);
    setToken(res.token);
    await loadMe();
  }

  function logout() {
    clearToken();
    setEmail(null);
    setDogState(null);
  }

  const value: AuthState = {
    email,
    dog,
    loading,
    isAuthed: Boolean(email),
    login,
    signup,
    logout,
    refresh: loadMe,
    setDog: setDogState,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
