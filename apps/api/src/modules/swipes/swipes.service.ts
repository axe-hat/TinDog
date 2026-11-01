import type { MatchSummary, PlanId, SwipeResponse } from "@tindog/shared";
import { withTransaction } from "../../db/pool.js";
import { badRequest, notFound } from "../../lib/errors.js";
import { assertCanMatch, lockDog } from "../usage.js";
import { getMatchFor, insertMessage, toMatchSummary } from "../matches/matches.service.js";
import { ownersOf, publishToUser } from "../../realtime/publisher.js";
import { pool } from "../../db/pool.js";
import { logger } from "../../logger.js";

const OPENERS = [
  "Woof! You had me at hello. 🐾",
  "Is it just me or is there a spark? 🔥",
  "I already told my humans about you.",
  "Fetch a coffee sometime? ☕",
  "You seem like a very good dog. Let's play!",
  "New best friend unlocked. 🎾",
];

/**
 * Record a like/pass and create the match when the like is mutual.
 *
 * Two dogs liking each other at the same instant is the classic race: each
 * transaction checks for the other's like before either has committed, and
 * the match is never created. An advisory lock on the (ordered) pair makes
 * the two transactions run one after the other, so exactly one of them sees
 * the other's like and inserts the match.
 */
export async function swipe(meId: number, plan: PlanId, targetId: number, liked: boolean): Promise<SwipeResponse> {
  if (targetId === meId) throw badRequest("You can't swipe on yourself");
  const [a, b] = meId < targetId ? [meId, targetId] : [targetId, meId];

  const result = await withTransaction(async (tx) => {
    await lockDog(tx, meId); // quota consistency for this dog
    await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('pair:' || $1::text || ':' || $2::text, 0))", [a, b]);

    const target = await tx.query<{ id: number; is_demo: boolean }>("SELECT id, is_demo FROM dogs WHERE id = $1", [targetId]);
    if (!target.rows[0]) throw notFound("Dog not found");

    const existing = await tx.query<{ id: number }>("SELECT id FROM matches WHERE dog_a = $1 AND dog_b = $2", [a, b]);
    let matchId = existing.rows[0]?.id ?? null;
    let isNew = false;

    if (liked && !matchId) {
      const reciprocal =
        target.rows[0].is_demo ||
        (await tx.query("SELECT 1 FROM swipes WHERE swiper_id = $1 AND target_id = $2 AND liked", [targetId, meId])).rowCount! > 0;
      if (reciprocal) {
        await assertCanMatch(tx, meId, plan); // throws before anything is written
        const created = await tx.query<{ id: number }>(
          "INSERT INTO matches (dog_a, dog_b, completed_by) VALUES ($1, $2, $3) RETURNING id",
          [a, b, meId],
        );
        matchId = created.rows[0]!.id;
        isNew = true;
        if (target.rows[0].is_demo) {
          const opener = OPENERS[Math.floor(Math.random() * OPENERS.length)]!;
          await insertMessage(tx, matchId, targetId, opener);
        }
      }
    }

    await tx.query(
      `INSERT INTO swipes (swiper_id, target_id, liked) VALUES ($1, $2, $3)
       ON CONFLICT (swiper_id, target_id) DO UPDATE SET liked = EXCLUDED.liked, created_at = now()`,
      [meId, targetId, liked],
    );

    const mine = matchId && liked ? await getMatchFor(tx, matchId, meId) : null;
    return { mine, matchId, isNew };
  });

  const match: MatchSummary | null = result.mine ? toMatchSummary(result.mine) : null;
  if (result.isNew && result.matchId) {
    // Fire-and-forget, but never unhandled: a rejected promise here would
    // crash the process. The match is committed either way.
    const matchId = result.matchId;
    notifyPartner(matchId, targetId).catch((err) => logger.error({ err, matchId }, "match notification failed"));
  }
  return { matched: match != null, match };
}

/** Tell the other dog's owner (if it's a real user) that they have a new match. */
async function notifyPartner(matchId: number, partnerDogId: number): Promise<void> {
  const owner = (await ownersOf(pool, [partnerDogId])).get(partnerDogId);
  if (!owner) return;
  const view = await getMatchFor(pool, matchId, partnerDogId);
  if (view) publishToUser(owner, "match:new", toMatchSummary(view));
}
