import { Queue } from "bullmq";
import { config } from "../config.js";
import { createRedis } from "../redis.js";

// Background work runs in the separate worker process (src/worker.ts) so slow
// or delayed tasks never hold up API request handling.

export const QUEUE_NAME = "tindog";

export type JobData =
  | { kind: "demo-reply"; matchId: number; demoDogId: number; inReplyTo: number }
  | { kind: "purge-refresh-tokens" };

let queue: Queue<JobData> | null = null;

export function getQueue(): Queue<JobData> {
  queue ??= new Queue<JobData>(QUEUE_NAME, {
    connection: createRedis("queue"),
    defaultJobOptions: { attempts: 3, backoff: { type: "exponential", delay: 1000 }, removeOnComplete: 1000, removeOnFail: 5000 },
  });
  return queue;
}

export async function enqueueDemoReply(matchId: number, demoDogId: number, inReplyTo: number): Promise<void> {
  await getQueue().add(
    "demo-reply",
    { kind: "demo-reply", matchId, demoDogId, inReplyTo },
    // Deterministic id: a retried request can't schedule two replies to one message.
    { delay: config.DEMO_REPLY_DELAY_MS, jobId: `demo-reply-${inReplyTo}` },
  );
}

export async function closeQueue(): Promise<void> {
  await queue?.close();
}
