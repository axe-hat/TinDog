import type { Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@tindog/shared";
import { getAccessToken, refreshSession } from "./api";

export type RealtimeSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: RealtimeSocket | null = null;
let connecting: Promise<RealtimeSocket> | null = null;

/**
 * One shared socket per tab. socket.io-client is loaded on first use, so
 * logged-out visitors never download it. `auth` is a callback, so every
 * reconnect presents a fresh access token.
 */
export function connectRealtime(): Promise<RealtimeSocket> {
  if (socket) return Promise.resolve(socket);
  connecting ??= import("socket.io-client").then(({ io }) => {
    const s: RealtimeSocket = io({
      path: "/socket.io",
      transports: ["websocket"],
      auth: (cb) => cb({ token: getAccessToken() }),
    });
    s.on("connect_error", async (err) => {
      // Access token expired while disconnected: refresh, then retry.
      if (err.message === "unauthorized" && (await refreshSession())) s.connect();
    });
    socket = s;
    connecting = null;
    return s;
  });
  return connecting;
}

export function disconnectRealtime() {
  socket?.disconnect();
  socket = null;
}
