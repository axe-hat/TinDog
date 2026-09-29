import type { ChatMessage, MatchSummary } from "./types";

// Typed Socket.IO contract. Both the server and the client import these so
// an event rename is a compile error on both sides.

export interface ServerToClientEvents {
  "message:new": (message: ChatMessage) => void;
  "match:new": (match: MatchSummary) => void;
  typing: (payload: { matchId: number; dogId: number }) => void;
}

export interface ClientToServerEvents {
  typing: (payload: { matchId: number }) => void;
}
