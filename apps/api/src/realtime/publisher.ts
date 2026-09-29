import { Emitter } from "@socket.io/redis-emitter";
import type { ServerToClientEvents } from "@tindog/shared";
import { createRedis } from "../redis.js";
import type { Queryable } from "../db/pool.js";

// Every realtime event goes out through Redis. Socket.IO nodes (joined via
// the Redis adapter) deliver it to whichever instance holds the user's socket,
// so API processes and background workers publish exactly the same way.

let emitter: Emitter<ServerToClientEvents> | null = null;

function getEmitter(): Emitter<ServerToClientEvents> {
  emitter ??= new Emitter<ServerToClientEvents>(createRedis("emitter"));
  return emitter;
}

export const userRoom = (userId: number) => `user:${userId}`;

export function publishToUser<E extends keyof ServerToClientEvents>(
  userId: number,
  event: E,
  ...args: Parameters<ServerToClientEvents[E]>
): void {
  getEmitter().to(userRoom(userId)).emit(event, ...args);
}

/** Map dog ids to the ids of the (non-demo) users that own them. */
export async function ownersOf(db: Queryable, dogIds: number[]): Promise<Map<number, number>> {
  const { rows } = await db.query<{ id: number; user_id: number }>(
    "SELECT id, user_id FROM dogs WHERE id = ANY($1::bigint[]) AND user_id IS NOT NULL",
    [dogIds],
  );
  return new Map(rows.map((r) => [r.id, r.user_id]));
}
