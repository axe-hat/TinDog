import { getPlan, type PlanId, type Usage } from "@tindog/shared";
import type { Queryable } from "../db/pool.js";
import { quotaExceeded } from "../lib/errors.js";

// Daily plan quotas, counted straight from indexed Postgres rows so they stay
// exact across any number of API instances. Days roll over at 00:00 UTC.

export function utcDayBounds(now = new Date()): { start: Date; end: Date } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return { start, end: new Date(start.getTime() + 86_400_000) };
}

export async function countMatchesToday(db: Queryable, dogId: number): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    "SELECT count(*) AS n FROM matches WHERE completed_by = $1 AND created_at >= $2",
    [dogId, utcDayBounds().start],
  );
  return rows[0]?.n ?? 0;
}

export async function countMessagesToday(db: Queryable, dogId: number): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    "SELECT count(*) AS n FROM messages WHERE sender_id = $1 AND created_at >= $2",
    [dogId, utcDayBounds().start],
  );
  return rows[0]?.n ?? 0;
}

export async function getUsage(db: Queryable, dogId: number, planId: PlanId): Promise<Usage> {
  const plan = getPlan(planId);
  const [matchesToday, messagesToday] = await Promise.all([countMatchesToday(db, dogId), countMessagesToday(db, dogId)]);
  return {
    matchesToday,
    messagesToday,
    matchesPerDay: plan.limits.matchesPerDay,
    messagesPerDay: plan.limits.messagesPerDay,
    resetsAt: utcDayBounds().end.toISOString(),
  };
}

export async function assertCanMatch(db: Queryable, dogId: number, planId: PlanId): Promise<void> {
  const limit = getPlan(planId).limits.matchesPerDay;
  if (limit == null) return;
  if ((await countMatchesToday(db, dogId)) >= limit) {
    throw quotaExceeded(`Your ${getPlan(planId).name} plan includes ${limit} new matches per day. Upgrade for unlimited matches.`, {
      quota: "matchesPerDay",
      limit,
      resetsAt: utcDayBounds().end.toISOString(),
    });
  }
}

export async function assertCanMessage(db: Queryable, dogId: number, planId: PlanId): Promise<void> {
  const limit = getPlan(planId).limits.messagesPerDay;
  if (limit == null) return;
  if ((await countMessagesToday(db, dogId)) >= limit) {
    throw quotaExceeded(`Your ${getPlan(planId).name} plan includes ${limit} messages per day. Upgrade for unlimited messages.`, {
      quota: "messagesPerDay",
      limit,
      resetsAt: utcDayBounds().end.toISOString(),
    });
  }
}

/** Serialises quota-checked writes for one dog so parallel requests can't overshoot a limit. */
export async function lockDog(db: Queryable, dogId: number): Promise<void> {
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended('dog:' || $1::text, 0))", [dogId]);
}
