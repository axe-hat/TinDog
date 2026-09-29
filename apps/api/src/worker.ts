import { Worker } from "bullmq";
import { createRedis, closeRedis } from "./redis.js";
import { pool } from "./db/pool.js";
import { logger } from "./logger.js";
import { getQueue, closeQueue, QUEUE_NAME, type JobData } from "./jobs/queue.js";
import { handleJob } from "./jobs/handlers.js";

// Background worker: run as many replicas as needed; BullMQ hands each job
// to exactly one of them.

const worker = new Worker<JobData>(QUEUE_NAME, (job) => handleJob(job.data), {
  connection: createRedis("worker"),
  concurrency: 20,
});
worker.on("failed", (job, err) => logger.error({ err, jobId: job?.id, kind: job?.data.kind }, "job failed"));

// Daily housekeeping, registered idempotently no matter how many workers start.
await getQueue().upsertJobScheduler("purge-refresh-tokens", { pattern: "17 3 * * *" }, {
  name: "purge-refresh-tokens",
  data: { kind: "purge-refresh-tokens" },
});

logger.info("TinDog worker started");

async function shutdown(signal: string) {
  logger.info({ signal }, "worker shutting down");
  await worker.close(); // waits for active jobs to finish
  await Promise.allSettled([closeQueue(), pool.end()]);
  await closeRedis();
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
