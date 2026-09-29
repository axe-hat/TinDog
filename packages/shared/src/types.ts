import type { PlanId } from "./plans";

// Response DTOs returned by the API.

export type Gender = "male" | "female" | "unknown";

export interface PublicDog {
  id: number;
  name: string;
  breed: string;
  age: number;
  gender: Gender;
  city: string;
  bio: string;
  photoUrl: string;
  /** Rounded distance from the viewer's dog, when both have a location. */
  distanceKm: number | null;
}

export interface MyDog extends PublicDog {
  location: { lat: number; lng: number } | null;
}

export interface Usage {
  matchesToday: number;
  messagesToday: number;
  matchesPerDay: number | null;
  messagesPerDay: number | null;
  resetsAt: string;
}

export interface Me {
  id: number;
  email: string;
  plan: PlanId;
  dog: MyDog;
  usage: Usage;
}

export interface AuthResponse {
  accessToken: string;
  expiresIn: number;
  me: Me;
}

export interface DiscoverResponse {
  dogs: PublicDog[];
  nextCursor: string | null;
}

export interface SwipeResponse {
  matched: boolean;
  match: MatchSummary | null;
}

export interface ChatMessage {
  id: number;
  matchId: number;
  senderId: number;
  body: string;
  createdAt: string;
  clientId: string | null;
}

export interface MatchSummary {
  id: number;
  dog: Pick<PublicDog, "id" | "name" | "breed" | "photoUrl" | "city">;
  lastMessage: string | null;
  lastMessageAt: string;
  createdAt: string;
}

export interface MatchesResponse {
  matches: MatchSummary[];
  nextCursor: string | null;
}

export interface ThreadResponse {
  match: MatchSummary;
  myDogId: number;
  messages: ChatMessage[];
  hasMore: boolean;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
    requestId?: string;
  };
}
