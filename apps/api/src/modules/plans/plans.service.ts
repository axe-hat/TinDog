import { getPlan, type Me, type PlanId } from "@tindog/shared";
import { pool, withTransaction } from "../../db/pool.js";
import { notFound } from "../../lib/errors.js";
import { loadMe } from "../auth/auth.service.js";

export async function currentPlan(userId: number): Promise<PlanId> {
  const { rows } = await pool.query<{ plan: PlanId }>("SELECT plan FROM users WHERE id = $1", [userId]);
  if (!rows[0]) throw notFound("Account not found");
  return rows[0].plan;
}

/**
 * Switch plan. This is the hook a payment provider's webhook would call after
 * a successful checkout; the demo exposes it directly and never takes payment.
 */
export async function changePlan(userId: number, plan: PlanId): Promise<Me> {
  return withTransaction(async (tx) => {
    await tx.query("UPDATE users SET plan = $2 WHERE id = $1", [userId, plan]);
    await tx.query("UPDATE dogs SET priority = $2 WHERE user_id = $1", [userId, getPlan(plan).priorityListing ? 1 : 0]);
    return loadMe(tx, userId);
  });
}
