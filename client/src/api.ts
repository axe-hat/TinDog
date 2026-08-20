// Thin fetch wrapper. All requests go to /api (proxied to the backend in dev,
// same-origin in production). The JWT is attached automatically when present.

const TOKEN_KEY = "tindog_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}
export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Content-Type", "application/json");
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`/api${path}`, { ...options, headers });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

export interface Dog {
  id: number;
  name: string;
  breed: string;
  age: number;
  gender: string;
  city: string;
  bio: string;
  photo: string;
}

export interface Plan {
  id: string;
  name: string;
  price: number;
  period: string;
  featured: boolean;
  features: string[];
  cta: string;
}

export interface MatchSummary {
  id: number;
  dog: Pick<Dog, "id" | "name" | "breed" | "photo" | "city">;
  lastMessage: string | null;
  lastAt: string;
}

export interface Message {
  id: number;
  sender_id: number;
  body: string;
  created_at: string;
}

export const api = {
  signup: (body: Record<string, unknown>) =>
    request<{ token: string; email: string }>("/auth/signup", { method: "POST", body: JSON.stringify(body) }),
  login: (body: Record<string, unknown>) =>
    request<{ token: string; email: string }>("/auth/login", { method: "POST", body: JSON.stringify(body) }),
  me: () => request<{ email: string; dog: Dog | null }>("/auth/me"),

  plans: () => request<{ plans: Plan[] }>("/plans"),

  discover: () => request<{ dogs: Dog[] }>("/dogs/discover"),
  updateProfile: (body: Record<string, unknown>) =>
    request<{ dog: Dog }>("/dogs/me", { method: "PUT", body: JSON.stringify(body) }),

  swipe: (targetId: number, liked: boolean) =>
    request<{ matched: boolean; dog: { id: number; name: string; photo: string; breed: string } | null }>(
      "/swipes",
      { method: "POST", body: JSON.stringify({ targetId, liked }) }
    ),

  matches: () => request<{ matches: MatchSummary[] }>("/matches"),
  thread: (id: number) =>
    request<{ match: { id: number; dog: Pick<Dog, "id" | "name" | "breed" | "photo"> }; myDogId: number; messages: Message[] }>(
      `/matches/${id}/messages`
    ),
  sendMessage: (id: number, body: string) =>
    request<{ messages: Message[] }>(`/matches/${id}/messages`, { method: "POST", body: JSON.stringify({ body }) }),
};
