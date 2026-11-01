import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import type { ClientToServerEvents, ServerToClientEvents } from "@tindog/shared";
import { config } from "../config.js";
import { createRedis } from "../redis.js";
import { verifyAccessToken } from "../lib/tokens.js";
import { pool } from "../db/pool.js";
import { logger } from "../logger.js";
import { socketConnections } from "../middleware/metrics.js";
import { userRoom } from "./publisher.js";

interface SocketData {
  userId: number;
  dogId: number;
  /** matchId -> when this socket last relayed typing for it (ms), to drop floods. */
  typingAt: Map<number, number>;
}

/** Clients send typing at most every 2 s; anything faster is ignored. */
const TYPING_MIN_INTERVAL_MS = 1000;

export type IoServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

export function attachSocketServer(httpServer: HttpServer): IoServer {
  const io: IoServer = new Server(httpServer, {
    path: "/socket.io",
    cors: { origin: config.corsOrigins, credentials: true },
    // Clients connect with websocket only, so load balancers need no sticky sessions.
    transports: ["websocket"],
  });
  io.adapter(createAdapter(createRedis("sio-pub"), createRedis("sio-sub")));

  io.use((socket, next) => {
    try {
      const token = String(socket.handshake.auth?.token ?? "");
      const claims = verifyAccessToken(token);
      socket.data = { userId: Number(claims.sub), dogId: claims.dog, typingAt: new Map() };
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    socketConnections.inc();
    void socket.join(userRoom(socket.data.userId));

    socket.on("typing", async ({ matchId }) => {
      if (!Number.isSafeInteger(matchId)) return;
      const { dogId, typingAt } = socket.data;
      const now = Date.now();
      if (now - (typingAt.get(matchId) ?? 0) < TYPING_MIN_INTERVAL_MS) return;
      typingAt.set(matchId, now);
      try {
        // Checked on every event (an indexed lookup, at most once a second):
        // a cached answer would keep relaying typing after an unmatch.
        const { rows } = await pool.query<{ partner_user: number | null }>(
          `SELECT o.user_id AS partner_user FROM matches m
             JOIN dogs o ON o.id = CASE WHEN m.dog_a = $2 THEN m.dog_b ELSE m.dog_a END
            WHERE m.id = $1 AND (m.dog_a = $2 OR m.dog_b = $2)`,
          [matchId, dogId],
        );
        const partner = rows[0]?.partner_user; // no row: not (or no longer) a member
        if (partner) io.to(userRoom(partner)).emit("typing", { matchId, dogId });
      } catch (err) {
        logger.warn({ err }, "typing relay failed");
      }
    });

    socket.on("disconnect", () => socketConnections.dec());
  });

  return io;
}
