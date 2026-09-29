import { randomBytes, randomUUID } from "node:crypto";
import type { Me, PlanId, SignupInput } from "@tindog/shared";
import { pool, withTransaction, type Queryable } from "../../db/pool.js";
import { config } from "../../config.js";
import { conflict, notFound, unauthorized } from "../../lib/errors.js";
import { DUMMY_HASH, hashPassword, verifyPassword } from "../../lib/passwords.js";
import { hashRefreshToken, newRefreshToken, signAccessToken } from "../../lib/tokens.js";
import { DOG_COLUMNS, toMyDog, type DogRow } from "../dogMapper.js";
import { getUsage } from "../usage.js";
import { logger } from "../../logger.js";

export interface Session {
  accessToken: string;
  refreshToken: string;
  me: Me;
}

const newAvatarSeed = () => randomBytes(9).toString("base64url");

export async function loadMe(db: Queryable, userId: number): Promise<Me> {
  const { rows } = await db.query<DogRow & { email: string; plan: PlanId; uid: number }>(
    `SELECT u.id AS uid, u.email, u.plan, ${DOG_COLUMNS}
       FROM users u JOIN dogs d ON d.user_id = u.id
      WHERE u.id = $1`,
    [userId],
  );
  const row = rows[0];
  if (!row) throw notFound("Account not found");
  return { id: row.uid, email: row.email, plan: row.plan, dog: toMyDog(row), usage: await getUsage(db, row.id, row.plan) };
}

async function issueSession(db: Queryable, userId: number, familyId: string = randomUUID()): Promise<Session> {
  const me = await loadMe(db, userId);
  const { token, hash } = newRefreshToken();
  await db.query(
    `INSERT INTO refresh_tokens (id, user_id, family_id, token_hash, expires_at)
     VALUES ($1, $2, $3, $4, now() + make_interval(days => $5))`,
    [randomUUID(), userId, familyId, hash, config.REFRESH_TOKEN_TTL_DAYS],
  );
  return { accessToken: signAccessToken({ sub: String(userId), dog: me.dog.id }), refreshToken: token, me };
}

export async function signup(input: SignupInput): Promise<Session> {
  const passwordHash = await hashPassword(input.password);
  try {
    return await withTransaction(async (tx) => {
      const { rows } = await tx.query<{ id: number }>(
        "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id",
        [input.email, passwordHash],
      );
      const userId = rows[0]!.id;
      await tx.query(
        `INSERT INTO dogs (user_id, name, breed, city, bio, avatar_seed)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [userId, input.dogName, input.breed || "Mixed breed", input.city,
          `Hi, I'm ${input.dogName}! Swipe right if you want to be my best friend.`, newAvatarSeed()],
      );
      return issueSession(tx, userId);
    });
  } catch (err) {
    if ((err as { code?: string }).code === "23505") throw conflict("That email is already registered");
    throw err;
  }
}

export async function login(email: string, password: string): Promise<Session> {
  const { rows } = await pool.query<{ id: number; password_hash: string }>(
    "SELECT id, password_hash FROM users WHERE lower(email) = lower($1)",
    [email],
  );
  const user = rows[0];
  // Always run one hash comparison so response time doesn't leak account existence.
  const ok = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !ok) throw unauthorized("Invalid email or password");
  return issueSession(pool, user.id);
}

/**
 * Rotate a refresh token. Each token is single-use; presenting an already-used
 * token means it was stolen and replayed, so the whole session family is revoked.
 */
export async function refresh(token: string | undefined): Promise<Session> {
  if (!token) throw unauthorized("No session");
  // The transaction returns null instead of throwing on reuse, so the family
  // revocation is committed before we answer 401 (a throw would roll it back).
  const session = await withTransaction(async (tx): Promise<Session | null> => {
    const { rows } = await tx.query<{ id: string; user_id: number; family_id: string; expires_at: Date; revoked_at: Date | null }>(
      "SELECT id, user_id, family_id, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = $1 FOR UPDATE",
      [hashRefreshToken(token)],
    );
    const row = rows[0];
    if (!row) throw unauthorized("Session expired");
    if (row.revoked_at) {
      await tx.query("UPDATE refresh_tokens SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL", [row.family_id]);
      logger.warn({ userId: row.user_id, family: row.family_id }, "refresh token reuse detected; family revoked");
      return null;
    }
    if (row.expires_at.getTime() <= Date.now()) throw unauthorized("Session expired");
    await tx.query("UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1", [row.id]);
    return issueSession(tx, row.user_id, row.family_id);
  });
  if (!session) throw unauthorized("Session expired");
  return session;
}

export async function logout(token: string | undefined): Promise<void> {
  if (!token) return;
  await pool.query(
    `UPDATE refresh_tokens SET revoked_at = now()
      WHERE family_id = (SELECT family_id FROM refresh_tokens WHERE token_hash = $1) AND revoked_at IS NULL`,
    [hashRefreshToken(token)],
  );
}

export async function purgeExpiredRefreshTokens(): Promise<number> {
  const { rowCount } = await pool.query(
    "DELETE FROM refresh_tokens WHERE expires_at < now() - interval '1 day' OR revoked_at < now() - interval '7 days'",
  );
  return rowCount ?? 0;
}
