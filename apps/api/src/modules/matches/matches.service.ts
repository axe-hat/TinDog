import type { ChatMessage, MatchSummary, MatchesResponse, MessagesQuery, PlanId, SendMessageInput, ThreadResponse } from "@tindog/shared";
import { pool, withTransaction, type Queryable } from "../../db/pool.js";
import { notFound } from "../../lib/errors.js";
import { decodeCursor, encodeCursor } from "../../lib/cursor.js";
import { photoUrl } from "../dogMapper.js";
import { assertCanMessage, lockDog } from "../usage.js";
import { ownersOf, publishToUser } from "../../realtime/publisher.js";
import { enqueueDemoReply } from "../../jobs/queue.js";
import { logger } from "../../logger.js";

interface MatchRow {
  id: number;
  dog_a: number;
  dog_b: number;
  created_at: Date;
  last_message_at: Date;
  last_message_preview: string | null;
  o_id: number;
  o_name: string;
  o_breed: string;
  o_city: string;
  o_photo_key: string | null;
  o_avatar_seed: string;
  o_is_demo: boolean;
}

interface MessageRow {
  id: number;
  match_id: number;
  sender_id: number;
  body: string;
  client_id: string | null;
  created_at: Date;
}

// "o" is the other dog in the match, from the point of view of dog $1.
const MATCH_SELECT = `
  SELECT m.id, m.dog_a, m.dog_b, m.created_at, m.last_message_at, m.last_message_preview,
         o.id AS o_id, o.name AS o_name, o.breed AS o_breed, o.city AS o_city,
         o.photo_key AS o_photo_key, o.avatar_seed AS o_avatar_seed, o.is_demo AS o_is_demo
    FROM matches m
    JOIN dogs o ON o.id = CASE WHEN m.dog_a = $1 THEN m.dog_b ELSE m.dog_a END`;

export function toMatchSummary(r: MatchRow): MatchSummary {
  return {
    id: r.id,
    dog: { id: r.o_id, name: r.o_name, breed: r.o_breed, city: r.o_city, photoUrl: photoUrl({ photo_key: r.o_photo_key, avatar_seed: r.o_avatar_seed }) },
    lastMessage: r.last_message_preview,
    lastMessageAt: r.last_message_at.toISOString(),
    createdAt: r.created_at.toISOString(),
  };
}

export function toChatMessage(r: MessageRow): ChatMessage {
  return { id: r.id, matchId: r.match_id, senderId: r.sender_id, body: r.body, clientId: r.client_id, createdAt: r.created_at.toISOString() };
}

/** A match as seen by `viewerDogId`, or null if that dog isn't part of it. */
export async function getMatchFor(db: Queryable, matchId: number, viewerDogId: number): Promise<MatchRow | null> {
  const { rows } = await db.query<MatchRow>(`${MATCH_SELECT} WHERE m.id = $2 AND (m.dog_a = $1 OR m.dog_b = $1)`, [viewerDogId, matchId]);
  return rows[0] ?? null;
}

type ListCursor = { t: string; id: number };

export async function listMatches(dogId: number, rawCursor: string | undefined, limit = 30): Promise<MatchesResponse> {
  const cursor = decodeCursor<ListCursor>(rawCursor, { t: "string", id: "number" });
  const params: unknown[] = [dogId, limit + 1];
  let cursorSql = "";
  if (cursor) {
    params.push(cursor.t, cursor.id);
    cursorSql = "AND (m.last_message_at, m.id) < ($3::timestamptz, $4)";
  }
  // One query with the partner dog joined in - no per-match lookups.
  const { rows } = await pool.query<MatchRow>(
    `${MATCH_SELECT}
      WHERE (m.dog_a = $1 OR m.dog_b = $1) ${cursorSql}
      ORDER BY m.last_message_at DESC, m.id DESC
      LIMIT $2`,
    params,
  );
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    matches: page.map(toMatchSummary),
    nextCursor: rows.length > limit && last ? encodeCursor({ t: last.last_message_at.toISOString(), id: last.id }) : null,
  };
}

export async function getThread(dogId: number, matchId: number, q: MessagesQuery): Promise<ThreadResponse> {
  const match = await getMatchFor(pool, matchId, dogId);
  if (!match) throw notFound("Match not found");
  const params: unknown[] = [matchId, q.limit + 1];
  if (q.before) params.push(q.before);
  const { rows } = await pool.query<MessageRow>(
    `SELECT id, match_id, sender_id, body, client_id, created_at FROM messages
      WHERE match_id = $1 ${q.before ? "AND id < $3" : ""}
      ORDER BY id DESC LIMIT $2`,
    params,
  );
  const page = rows.slice(0, q.limit).reverse();
  return { match: toMatchSummary(match), myDogId: dogId, messages: page.map(toChatMessage), hasMore: rows.length > q.limit };
}

/** Insert a message and update the match's denormalised preview, inside the caller's transaction. */
export async function insertMessage(
  db: Queryable,
  matchId: number,
  senderId: number,
  body: string,
  clientId: string | null = null,
): Promise<{ message: ChatMessage; created: boolean }> {
  const inserted = await db.query<MessageRow>(
    `INSERT INTO messages (match_id, sender_id, body, client_id) VALUES ($1, $2, $3, $4)
     ON CONFLICT (sender_id, client_id) WHERE client_id IS NOT NULL DO NOTHING
     RETURNING id, match_id, sender_id, body, client_id, created_at`,
    [matchId, senderId, body, clientId],
  );
  if (inserted.rows[0]) {
    await db.query("UPDATE matches SET last_message_at = now(), last_message_preview = left($2, 140) WHERE id = $1", [matchId, body]);
    return { message: toChatMessage(inserted.rows[0]), created: true };
  }
  // Same clientId seen before: this is a retry, return the original message.
  const existing = await db.query<MessageRow>(
    "SELECT id, match_id, sender_id, body, client_id, created_at FROM messages WHERE sender_id = $1 AND client_id = $2",
    [senderId, clientId],
  );
  return { message: toChatMessage(existing.rows[0]!), created: false };
}

/** Deliver a new message to both participants' sockets (demo dogs have no socket). */
export async function broadcastMessage(message: ChatMessage, dogIds: number[]): Promise<void> {
  const owners = await ownersOf(pool, dogIds);
  for (const userId of owners.values()) publishToUser(userId, "message:new", message);
}

export async function sendMessage(dogId: number, plan: PlanId, matchId: number, input: SendMessageInput): Promise<ChatMessage> {
  const { message, created, match } = await withTransaction(async (tx) => {
    await lockDog(tx, dogId);
    const match = await getMatchFor(tx, matchId, dogId);
    if (!match) throw notFound("Match not found");
    await assertCanMessage(tx, dogId, plan);
    return { ...(await insertMessage(tx, matchId, dogId, input.body, input.clientId ?? null)), match };
  });

  if (created) {
    await broadcastMessage(message, [match.dog_a, match.dog_b]);
    if (match.o_is_demo) {
      await enqueueDemoReply(matchId, match.o_id, message.id).catch((err) =>
        logger.error({ err, matchId }, "failed to enqueue demo reply"),
      );
    }
  }
  return message;
}

export async function unmatch(dogId: number, matchId: number): Promise<void> {
  const { rows } = await pool.query<{ dog_a: number; dog_b: number }>(
    "DELETE FROM matches WHERE id = $1 AND (dog_a = $2 OR dog_b = $2) RETURNING dog_a, dog_b",
    [matchId, dogId],
  );
  const removed = rows[0];
  if (!removed) throw notFound("Match not found");
  try {
    // Both owners (and the unmatcher's other tabs) drop the conversation.
    const owners = await ownersOf(pool, [removed.dog_a, removed.dog_b]);
    for (const userId of owners.values()) publishToUser(userId, "match:removed", { matchId });
  } catch (err) {
    logger.error({ err, matchId }, "unmatch notification failed");
  }
}
