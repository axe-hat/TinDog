import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { Worker } from "bullmq";
import { pool } from "../src/db/pool.js";
import { createRedis } from "../src/redis.js";
import { QUEUE_NAME, type JobData } from "../src/jobs/queue.js";
import { handleJob } from "../src/jobs/handlers.js";
import { api, bearer, closeAll, demoDogIds, resetDb, setPlan, signup, type TestUser } from "./helpers.js";

beforeEach(() => resetDb());
afterAll(() => closeAll());

const like = (u: TestUser, targetId: number, liked = true) =>
  api().post("/api/swipes").set(bearer(u)).send({ targetId, liked });

async function matchCount(a: number, b: number): Promise<number> {
  const { rows } = await pool.query<{ n: number }>(
    "SELECT count(*) AS n FROM matches WHERE dog_a = least($1::bigint, $2::bigint) AND dog_b = greatest($1::bigint, $2::bigint)",
    [a, b],
  );
  return rows[0]!.n;
}

describe("swipes and matches", () => {
  it("demo dogs like back instantly and open the conversation", async () => {
    const u = await signup();
    const [demo] = await demoDogIds();
    const res = await like(u, demo!).expect(200);
    expect(res.body.matched).toBe(true);
    expect(res.body.match.dog.id).toBe(demo);
    expect(res.body.match.lastMessage).toBeTruthy();

    const list = await api().get("/api/matches").set(bearer(u)).expect(200);
    expect(list.body.matches).toHaveLength(1);
    const thread = await api().get(`/api/matches/${res.body.match.id}/messages`).set(bearer(u)).expect(200);
    expect(thread.body.messages).toHaveLength(1);
    expect(thread.body.messages[0].senderId).toBe(demo);
  });

  it("a pass never matches", async () => {
    const u = await signup();
    const [demo] = await demoDogIds();
    const res = await like(u, demo!, false).expect(200);
    expect(res.body).toEqual({ matched: false, match: null });
  });

  it("real dogs match only when the like is mutual", async () => {
    const a = await signup();
    const b = await signup();
    expect((await like(a, b.me.dog.id).expect(200)).body.matched).toBe(false);
    const res = await like(b, a.me.dog.id).expect(200);
    expect(res.body.matched).toBe(true);
    expect(res.body.match.lastMessage).toBeNull(); // no fake opener between real users
    expect(await matchCount(a.me.dog.id, b.me.dog.id)).toBe(1);
  });

  it("simultaneous mutual likes create exactly one match (race condition)", async () => {
    for (let i = 0; i < 15; i++) {
      const a = await signup();
      const b = await signup();
      const [ra, rb] = await Promise.all([like(a, b.me.dog.id), like(b, a.me.dog.id)]);
      expect(ra.status).toBe(200);
      expect(rb.status).toBe(200);
      // At least one side must learn about the match, and there is exactly one row.
      expect(ra.body.matched || rb.body.matched).toBe(true);
      expect(await matchCount(a.me.dog.id, b.me.dog.id)).toBe(1);
    }
  });

  it("rejects swiping on yourself or a missing dog", async () => {
    const u = await signup();
    await like(u, u.me.dog.id).expect(400);
    await like(u, 999_999).expect(404);
    await api().post("/api/swipes").set(bearer(u)).send({ targetId: "1", liked: true }).expect(400);
  });

  it("enforces the free plan's 5 new matches per day, then lifts it on upgrade", async () => {
    const u = await signup();
    const demos = await demoDogIds();
    for (const id of demos.slice(0, 5)) expect((await like(u, id).expect(200)).body.matched).toBe(true);

    const blocked = await like(u, demos[5]!).expect(429);
    expect(blocked.body.error.code).toBe("quota_exceeded");
    expect(blocked.body.error.details).toMatchObject({ quota: "matchesPerDay", limit: 5 });
    // The blocked like must not have been recorded, so the dog is still in the deck.
    const deck = await api().get("/api/dogs/discover?limit=50").set(bearer(u)).expect(200);
    expect(deck.body.dogs.map((d: { id: number }) => d.id)).toContain(demos[5]);

    // Passing is always allowed.
    await like(u, demos[6]!, false).expect(200);

    await setPlan(u, "labrador");
    expect((await like(u, demos[5]!).expect(200)).body.matched).toBe(true);
    const me = await api().get("/api/auth/me").set(bearer(u)).expect(200);
    expect(me.body.usage.matchesToday).toBe(6);
  });

  it("unmatch removes the conversation for both sides", async () => {
    const u = await signup();
    const [demo] = await demoDogIds();
    const { body } = await like(u, demo!).expect(200);
    await api().delete(`/api/matches/${body.match.id}`).set(bearer(u)).expect(204);
    await api().get(`/api/matches/${body.match.id}/messages`).set(bearer(u)).expect(404);
    await api().delete(`/api/matches/${body.match.id}`).set(bearer(u)).expect(404);
  });
});

describe("messages", () => {
  async function matchedWithDemo(u: TestUser): Promise<number> {
    const [demo] = await demoDogIds();
    return (await like(u, demo!).expect(200)).body.match.id;
  }

  it("sends and lists messages, newest preview on the match", async () => {
    const u = await signup();
    const matchId = await matchedWithDemo(u);
    const sent = await api().post(`/api/matches/${matchId}/messages`).set(bearer(u)).send({ body: "  Hi there!  " }).expect(201);
    expect(sent.body.message).toMatchObject({ body: "Hi there!", senderId: u.me.dog.id, matchId });

    const list = await api().get("/api/matches").set(bearer(u)).expect(200);
    expect(list.body.matches[0].lastMessage).toBe("Hi there!");
    await api().post(`/api/matches/${matchId}/messages`).set(bearer(u)).send({ body: "   " }).expect(400);
  });

  it("is idempotent when the client retries with the same clientId", async () => {
    const u = await signup();
    const matchId = await matchedWithDemo(u);
    const clientId = "7f1f7a9e-0c3e-4c55-9d7c-0e5c2f7b9a11";
    const a = await api().post(`/api/matches/${matchId}/messages`).set(bearer(u)).send({ body: "once", clientId }).expect(201);
    const b = await api().post(`/api/matches/${matchId}/messages`).set(bearer(u)).send({ body: "once", clientId }).expect(201);
    expect(b.body.message.id).toBe(a.body.message.id);
    const thread = await api().get(`/api/matches/${matchId}/messages`).set(bearer(u)).expect(200);
    expect(thread.body.messages.filter((m: { body: string }) => m.body === "once")).toHaveLength(1);
  });

  it("paginates older messages with ?before", async () => {
    const u = await signup();
    await setPlan(u, "labrador");
    const matchId = await matchedWithDemo(u);
    for (let i = 1; i <= 7; i++) {
      await api().post(`/api/matches/${matchId}/messages`).set(bearer(u)).send({ body: `m${i}` }).expect(201);
    }
    const page1 = await api().get(`/api/matches/${matchId}/messages?limit=3`).set(bearer(u)).expect(200);
    expect(page1.body.messages.map((m: { body: string }) => m.body)).toEqual(["m5", "m6", "m7"]);
    expect(page1.body.hasMore).toBe(true);
    const before = page1.body.messages[0].id;
    const page2 = await api().get(`/api/matches/${matchId}/messages?limit=3&before=${before}`).set(bearer(u)).expect(200);
    expect(page2.body.messages.map((m: { body: string }) => m.body)).toEqual(["m2", "m3", "m4"]);
  });

  it("enforces the free plan's 10 messages per day", async () => {
    const u = await signup();
    const matchId = await matchedWithDemo(u);
    for (let i = 0; i < 10; i++) {
      await api().post(`/api/matches/${matchId}/messages`).set(bearer(u)).send({ body: `hi ${i}` }).expect(201);
    }
    const res = await api().post(`/api/matches/${matchId}/messages`).set(bearer(u)).send({ body: "one more" }).expect(429);
    expect(res.body.error.details).toMatchObject({ quota: "messagesPerDay", limit: 10 });
  });

  it("parallel sends cannot overshoot the daily quota", async () => {
    const u = await signup();
    const matchId = await matchedWithDemo(u);
    const results = await Promise.all(
      Array.from({ length: 16 }, (_, i) =>
        api().post(`/api/matches/${matchId}/messages`).set(bearer(u)).send({ body: `burst ${i}` }),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(10);
    expect(results.filter((r) => r.status === 429)).toHaveLength(6);
  });

  it("keeps conversations private to their two dogs", async () => {
    const owner = await signup();
    const stranger = await signup();
    const matchId = await matchedWithDemo(owner);
    await api().get(`/api/matches/${matchId}/messages`).set(bearer(stranger)).expect(404);
    await api().post(`/api/matches/${matchId}/messages`).set(bearer(stranger)).send({ body: "hi" }).expect(404);
  });

  it("a retried demo-reply job does not post the reply twice", async () => {
    const u = await signup();
    const matchId = await matchedWithDemo(u);
    const [demo] = await demoDogIds();
    const sent = await api().post(`/api/matches/${matchId}/messages`).set(bearer(u)).send({ body: "Hello?" }).expect(201);
    const job: JobData = { kind: "demo-reply", matchId, demoDogId: demo!, inReplyTo: sent.body.message.id };
    // BullMQ runs the handler again when an attempt fails after the insert committed
    await handleJob(job);
    await handleJob(job);
    const thread = await api().get(`/api/matches/${matchId}/messages`).set(bearer(u)).expect(200);
    expect(thread.body.messages.map((m: { senderId: number }) => m.senderId)).toEqual([demo, u.me.dog.id, demo]);
  });

  it("demo replies to different messages are separate messages", async () => {
    const u = await signup();
    const matchId = await matchedWithDemo(u);
    const [demo] = await demoDogIds();
    for (const body of ["one", "two"]) {
      const sent = await api().post(`/api/matches/${matchId}/messages`).set(bearer(u)).send({ body }).expect(201);
      await handleJob({ kind: "demo-reply", matchId, demoDogId: demo!, inReplyTo: sent.body.message.id });
    }
    const thread = await api().get(`/api/matches/${matchId}/messages`).set(bearer(u)).expect(200);
    expect(thread.body.messages).toHaveLength(5); // opener, one, reply, two, reply
  });

  it("demo dogs reply through the background worker", async () => {
    const worker = new Worker<JobData>(QUEUE_NAME, (job) => handleJob(job.data), { connection: createRedis("test-worker") });
    try {
      const u = await signup();
      const matchId = await matchedWithDemo(u);
      await api().post(`/api/matches/${matchId}/messages`).set(bearer(u)).send({ body: "Want to play?" }).expect(201);

      let messages: Array<{ senderId: number }> = [];
      for (let i = 0; i < 50 && messages.length < 3; i++) {
        await new Promise((r) => setTimeout(r, 100));
        messages = (await api().get(`/api/matches/${matchId}/messages`).set(bearer(u))).body.messages;
      }
      expect(messages).toHaveLength(3); // opener, mine, reply
      expect(messages[2]!.senderId).not.toBe(u.me.dog.id);
    } finally {
      await worker.close();
    }
  });
});
