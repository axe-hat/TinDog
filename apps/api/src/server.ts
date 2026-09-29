import http from "node:http";
import { config } from "./config.js";
import { logger } from "./logger.js";
import { createApp } from "./app.js";
import { pool } from "./db/pool.js";
import { migrate } from "./db/migrate.js";
import { seedDemoDogs } from "./db/seed.js";
import { closeRedis } from "./redis.js";
import { closeQueue } from "./jobs/queue.js";
import { attachSocketServer } from "./realtime/socket.js";

// Migrations take a Postgres advisory lock, so any number of replicas can
// boot at once and exactly one applies pending changes.
await migrate();
if (config.SEED_DEMO_DOGS) await seedDemoDogs();

const server = http.createServer(createApp());
// Keep idle keep-alive sockets open longer than typical LB idle timeouts (60s).
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
const io = attachSocketServer(server);

server.listen(config.PORT, () => logger.info({ port: config.PORT }, "TinDog API listening"));

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "shutting down");
  const force = setTimeout(() => process.exit(1), 15_000).unref();
  // Stop taking new connections, let in-flight requests finish, then close pools.
  await new Promise<void>((resolve) => io.close(() => resolve()));
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await Promise.allSettled([closeQueue(), pool.end()]);
  await closeRedis();
  clearTimeout(force);
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
