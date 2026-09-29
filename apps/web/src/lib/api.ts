import type {
  ApiErrorBody, AuthResponse, ChatMessage, DiscoverResponse, Me, MatchesResponse,
  MyDog, ProfileUpdateInput, SwipeResponse, ThreadResponse, PlanId,
} from "@tindog/shared";

// Fetch client. The access token lives only in memory (never localStorage);
// on a 401 the client silently refreshes it once using the httpOnly refresh
// cookie, then retries the request.

let accessToken: string | null = null;
let refreshing: Promise<AuthResponse | null> | null = null;
const listeners = new Set<(token: string | null) => void>();

export const getAccessToken = () => accessToken;

export function setAccessToken(token: string | null) {
  accessToken = token;
  listeners.forEach((l) => l(token));
}

export function onAccessToken(listener: (token: string | null) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

async function raw<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  if (auth && accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  const res = await fetch(`/api${path}`, { ...init, headers, credentials: "same-origin" });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = (data as ApiErrorBody).error;
    throw new ApiError(res.status, err?.code ?? "http_error", err?.message ?? `Request failed (${res.status})`, err?.details);
  }
  return data as T;
}

/** Single-flight refresh: concurrent 401s share one /auth/refresh call. */
export function refreshSession(): Promise<AuthResponse | null> {
  refreshing ??= raw<AuthResponse>("/auth/refresh", { method: "POST" }, false)
    .then((r) => {
      setAccessToken(r.accessToken);
      return r;
    })
    .catch(() => {
      setAccessToken(null);
      return null;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  try {
    return await raw<T>(path, init);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401 && (await refreshSession())) return raw<T>(path, init);
    throw err;
  }
}

const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

function qs(params: Record<string, string | number | undefined | null>): string {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v != null && v !== "") s.set(k, String(v));
  const str = s.toString();
  return str ? `?${str}` : "";
}

export interface DiscoverFilters {
  radiusKm?: number;
  gender?: "male" | "female";
  minAge?: number;
  maxAge?: number;
}

export const api = {
  signup: (body: { email: string; password: string; dogName: string; breed?: string; city?: string }) =>
    raw<AuthResponse>("/auth/signup", json("POST", body), false),
  login: (body: { email: string; password: string }) => raw<AuthResponse>("/auth/login", json("POST", body), false),
  logout: () => raw<void>("/auth/logout", { method: "POST" }, false),
  me: () => request<Me>("/auth/me"),

  changePlan: (plan: PlanId) => request<Me>("/plans/current", json("PUT", { plan })),

  discover: (filters: DiscoverFilters, cursor?: string | null) =>
    request<DiscoverResponse>(`/dogs/discover${qs({ ...filters, cursor, limit: 20 })}`),
  updateProfile: (body: ProfileUpdateInput) => request<{ dog: MyDog }>("/dogs/me", json("PATCH", body)),
  uploadPhoto: (file: File) => {
    const form = new FormData();
    form.append("photo", file);
    return request<{ dog: MyDog }>("/dogs/me/photo", { method: "POST", body: form });
  },
  newAvatar: () => request<{ dog: MyDog }>("/dogs/me/avatar", { method: "POST" }),

  swipe: (targetId: number, liked: boolean) => request<SwipeResponse>("/swipes", json("POST", { targetId, liked })),

  matches: (cursor?: string | null) => request<MatchesResponse>(`/matches${qs({ cursor })}`),
  thread: (matchId: number, before?: number) => request<ThreadResponse>(`/matches/${matchId}/messages${qs({ before, limit: 30 })}`),
  sendMessage: (matchId: number, body: string, clientId: string) =>
    request<{ message: ChatMessage }>(`/matches/${matchId}/messages`, json("POST", { body, clientId })),
  unmatch: (matchId: number) => request<void>(`/matches/${matchId}`, { method: "DELETE" }),
};
