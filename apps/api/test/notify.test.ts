import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// Make the partner lookup behind the new-match notification fail. Before the
// fix the rejected fire-and-forget promise was unhandled, which crashes a
// Node process (and fails this test run).
vi.mock("../src/realtime/publisher.js", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/realtime/publisher.js")>();
  return { ...real, ownersOf: vi.fn().mockRejectedValue(new Error("postgres went away")) };
});

const { api, bearer, closeAll, resetDb, signup } = await import("./helpers.js");

beforeEach(() => resetDb({ demo: false }));
afterAll(() => closeAll());

describe("new-match notification failure", () => {
  it("still returns the match and does not leave an unhandled rejection", async () => {
    const a = await signup();
    const b = await signup();
    await api().post("/api/swipes").set(bearer(a)).send({ targetId: b.me.dog.id, liked: true }).expect(200);
    const res = await api().post("/api/swipes").set(bearer(b)).send({ targetId: a.me.dog.id, liked: true }).expect(200);
    expect(res.body.matched).toBe(true);
    await new Promise((r) => setTimeout(r, 200)); // let the notification settle
  });

  it("unmatch still succeeds when the notification cannot be sent", async () => {
    const a = await signup();
    const b = await signup();
    await api().post("/api/swipes").set(bearer(a)).send({ targetId: b.me.dog.id, liked: true }).expect(200);
    const res = await api().post("/api/swipes").set(bearer(b)).send({ targetId: a.me.dog.id, liked: true }).expect(200);
    await api().delete(`/api/matches/${res.body.match.id}`).set(bearer(a)).expect(204);
  });
});
