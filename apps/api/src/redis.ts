import { Redis, type RedisOptions } from "ioredis";
import { config } from "./config.js";
import { logger } from "./logger.js";

// BullMQ requires maxRetriesPerRequest: null on the connections it uses; the
// same setting is harmless for the rest, so every connection shares it.
const options: RedisOptions = { maxRetriesPerRequest: null, enableReadyCheck: true };

const connections: Redis[] = [];

export function createRedis(name: string): Redis {
  const client = new Redis(config.REDIS_URL, { ...options, connectionName: `tindog-${name}` });
  client.on("error", (err) => logger.error({ err, redis: name }, "redis error"));
  connections.push(client);
  return client;
}

/** Shared command connection (rate limits, readiness checks). */
export const redis = createRedis("main");

export async function closeRedis(): Promise<void> {
  await Promise.all(connections.map((c) => c.quit().catch(() => c.disconnect())));
}
