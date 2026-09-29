import request from "supertest";
import type { AuthResponse } from "@tindog/shared";
import { createApp } from "../src/app.js";
import { pool } from "../src/db/pool.js";
import { migrate } from "../src/db/migrate.js";
import { seedDemoDogs } from "../src/db/seed.js";
import { redis, closeRedis } from "../src/redis.js";
import { closeQueue } from "../src/jobs/queue.js";

export const app = createApp();
export const api = () => request(app);

export async function resetDb({ demo = true } = {}): Promise<void> {
  await migrate();
  await pool.query("TRUNCATE users, dogs, swipes, matches, messages, refresh_tokens RESTART IDENTITY CASCADE");
  await redis.flushdb();
  if (demo) await seedDemoDogs();
}

export async function closeAll(): Promise<void> {
  await closeQueue();
  await pool.end();
  await closeRedis();
}

let counter = 0;

export interface TestUser {
  token: string;
  me: AuthResponse["me"];
  cookie: string;
  email: string;
  password: string;
}

export async function signup(overrides: Partial<{ email: string; dogName: string; city: string }> = {}): Promise<TestUser> {
  counter += 1;
  const email = overrides.email ?? `dog${counter}-${Date.now()}@example.com`;
  const password = "correct-horse-battery";
  const res = await api()
    .post("/api/auth/signup")
    .send({ email, password, dogName: overrides.dogName ?? `Dog${counter}`, breed: "Beagle", city: overrides.city ?? "" })
    .expect(201);
  const cookie = String(res.headers["set-cookie"]?.[0] ?? "").split(";")[0]!;
  return { token: res.body.accessToken, me: res.body.me, cookie, email, password };
}

export const bearer = (u: TestUser) => ({ Authorization: `Bearer ${u.token}` });

export async function demoDogIds(): Promise<number[]> {
  const { rows } = await pool.query<{ id: number }>("SELECT id FROM dogs WHERE is_demo ORDER BY id");
  return rows.map((r) => r.id);
}

export async function setPlan(u: TestUser, plan: "chihuahua" | "labrador" | "mastiff") {
  await api().put("/api/plans/current").set(bearer(u)).send({ plan }).expect(200);
}
