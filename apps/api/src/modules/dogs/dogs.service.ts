import { randomBytes, randomUUID } from "node:crypto";
import type { DiscoverQuery, DiscoverResponse, MyDog, ProfileUpdateInput } from "@tindog/shared";
import { pool } from "../../db/pool.js";
import { badRequest, notFound } from "../../lib/errors.js";
import { decodeCursor, encodeCursor } from "../../lib/cursor.js";
import { boundingBox, haversineSql } from "../../lib/geo.js";
import { sniffImageType, storage } from "../../storage/index.js";
import { logger } from "../../logger.js";
import { DOG_COLUMNS, toMyDog, toPublicDog, type DogRow } from "../dogMapper.js";

export async function getDog(dogId: number): Promise<DogRow> {
  const { rows } = await pool.query<DogRow>(`SELECT ${DOG_COLUMNS} FROM dogs d WHERE d.id = $1`, [dogId]);
  if (!rows[0]) throw notFound("Dog not found");
  return rows[0];
}

type DiscoverCursor = { p: number; t: string; id: number };

/**
 * The swipe deck. Keyset-paginated on (priority, last_active_at, id) so it
 * stays O(page) at any table size - no OFFSET, no ORDER BY random(). A radius
 * filter first narrows by an indexed lat/lng bounding box, then applies the
 * exact great-circle distance.
 */
export async function discover(meId: number, q: DiscoverQuery): Promise<DiscoverResponse> {
  const me = await getDog(meId);
  const cursor = decodeCursor<DiscoverCursor>(q.cursor, { p: "number", t: "string", id: "number" });
  const hasGeo = me.lat != null && me.lng != null;

  const params: unknown[] = [meId];
  const add = (v: unknown) => `$${params.push(v)}`;
  const where = [
    "d.id <> $1",
    "NOT EXISTS (SELECT 1 FROM swipes s WHERE s.swiper_id = $1 AND s.target_id = d.id)",
  ];

  let distanceSelect = "NULL::float8";
  if (hasGeo) {
    const lat = add(me.lat);
    const lng = add(me.lng);
    distanceSelect = `CASE WHEN d.lat IS NULL THEN NULL ELSE ${haversineSql("d.lat", "d.lng", lat, lng)} END`;
    if (q.radiusKm) {
      const box = boundingBox({ lat: me.lat!, lng: me.lng! }, q.radiusKm);
      where.push(`d.lat BETWEEN ${add(box.minLat)} AND ${add(box.maxLat)}`);
      // Handle boxes that wrap around the antimeridian.
      if (box.maxLng - box.minLng >= 360) {
        // whole longitude range
      } else if (box.minLng < -180) {
        where.push(`(d.lng >= ${add(box.minLng + 360)} OR d.lng <= ${add(box.maxLng)})`);
      } else if (box.maxLng > 180) {
        where.push(`(d.lng >= ${add(box.minLng)} OR d.lng <= ${add(box.maxLng - 360)})`);
      } else {
        where.push(`d.lng BETWEEN ${add(box.minLng)} AND ${add(box.maxLng)}`);
      }
      where.push(`${haversineSql("d.lat", "d.lng", lat, lng)} <= ${add(q.radiusKm)}`);
    }
  }
  if (q.gender) where.push(`d.gender = ${add(q.gender)}`);
  if (q.minAge != null) where.push(`d.age >= ${add(q.minAge)}`);
  if (q.maxAge != null) where.push(`d.age <= ${add(q.maxAge)}`);
  if (cursor) {
    where.push(`(d.priority, d.last_active_at, d.id) < (${add(cursor.p)}, ${add(cursor.t)}::timestamptz, ${add(cursor.id)})`);
  }

  const limit = q.limit;
  const { rows } = await pool.query<DogRow & { distance_km: number | null }>(
    `SELECT ${DOG_COLUMNS}, ${distanceSelect} AS distance_km
       FROM dogs d
      WHERE ${where.join(" AND ")}
      ORDER BY d.priority DESC, d.last_active_at DESC, d.id DESC
      LIMIT ${add(limit + 1)}`,
    params,
  );

  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    dogs: page.map((r) => toPublicDog(r, r.distance_km)),
    nextCursor:
      rows.length > limit && last
        ? encodeCursor({ p: last.priority, t: last.last_active_at.toISOString(), id: last.id })
        : null,
  };
}

/** Bump last_active_at at most every 5 minutes, so browsing doesn't write on every request. */
export async function touchActivity(dogId: number): Promise<void> {
  await pool.query(
    "UPDATE dogs SET last_active_at = now() WHERE id = $1 AND last_active_at < now() - interval '5 minutes'",
    [dogId],
  );
}

export async function updateProfile(dogId: number, input: ProfileUpdateInput): Promise<MyDog> {
  const sets: string[] = [];
  const params: unknown[] = [dogId];
  const set = (col: string, v: unknown) => sets.push(`${col} = $${params.push(v)}`);

  if (input.name !== undefined) set("name", input.name);
  if (input.breed !== undefined) set("breed", input.breed || "Mixed breed");
  if (input.age !== undefined) set("age", input.age);
  if (input.gender !== undefined) set("gender", input.gender);
  if (input.city !== undefined) set("city", input.city);
  if (input.bio !== undefined) set("bio", input.bio);
  if (input.location !== undefined) {
    set("lat", input.location?.lat ?? null);
    set("lng", input.location?.lng ?? null);
  }
  if (sets.length === 0) throw badRequest("Nothing to update");

  const { rows } = await pool.query<DogRow>(
    `UPDATE dogs d SET ${sets.join(", ")} WHERE d.id = $1 RETURNING ${DOG_COLUMNS}`,
    params,
  );
  return toMyDog(rows[0]!);
}

export async function newAvatar(dogId: number): Promise<MyDog> {
  const old = await getDog(dogId);
  const { rows } = await pool.query<DogRow>(
    `UPDATE dogs d SET avatar_seed = $2, photo_key = NULL WHERE d.id = $1 RETURNING ${DOG_COLUMNS}`,
    [dogId, randomBytes(9).toString("base64url")],
  );
  if (old.photo_key) void removeQuietly(old.photo_key);
  return toMyDog(rows[0]!);
}

export async function setPhoto(dogId: number, file: Buffer): Promise<MyDog> {
  const type = sniffImageType(file);
  if (!type) throw badRequest("Photo must be a JPEG, PNG or WebP image");
  const old = await getDog(dogId);
  const key = `dogs/${dogId}/${randomUUID()}.${type.ext}`;
  await storage.put(key, file, type.mime);
  const { rows } = await pool.query<DogRow>(
    `UPDATE dogs d SET photo_key = $2 WHERE d.id = $1 RETURNING ${DOG_COLUMNS}`,
    [dogId, key],
  );
  if (old.photo_key) void removeQuietly(old.photo_key);
  return toMyDog(rows[0]!);
}

async function removeQuietly(key: string): Promise<void> {
  try {
    await storage.remove(key);
  } catch (err) {
    logger.warn({ err, key }, "failed to delete old photo");
  }
}
