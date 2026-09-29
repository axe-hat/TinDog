import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { api, bearer, closeAll, demoDogIds, resetDb, setPlan, signup } from "./helpers.js";

beforeEach(() => resetDb());
afterAll(() => closeAll());

const AUSTIN = { lat: 30.2672, lng: -97.7431 };

describe("discover", () => {
  it("never shows my own dog", async () => {
    const u = await signup();
    const res = await api().get("/api/dogs/discover?limit=50").set(bearer(u)).expect(200);
    expect(res.body.dogs).toHaveLength(12);
    expect(res.body.dogs.map((d: { id: number }) => d.id)).not.toContain(u.me.dog.id);
    expect(res.body.nextCursor).toBeNull();
  });

  it("paginates with keyset cursors - every dog exactly once", async () => {
    const u = await signup();
    const seen: number[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const qs: string = cursor ? `&cursor=${encodeURIComponent(cursor)}` : "";
      const res = await api().get(`/api/dogs/discover?limit=5${qs}`).set(bearer(u)).expect(200);
      seen.push(...res.body.dogs.map((d: { id: number }) => d.id));
      cursor = res.body.nextCursor;
      pages += 1;
    } while (cursor && pages < 10);
    expect(pages).toBe(3);
    expect(new Set(seen).size).toBe(12);
    expect(seen).toHaveLength(12);
  });

  it("hides dogs I already swiped on", async () => {
    const u = await signup();
    const [first, second] = await demoDogIds();
    await api().post("/api/swipes").set(bearer(u)).send({ targetId: first, liked: false }).expect(200);
    await api().post("/api/swipes").set(bearer(u)).send({ targetId: second, liked: true }).expect(200);
    const res = await api().get("/api/dogs/discover?limit=50").set(bearer(u)).expect(200);
    const ids = res.body.dogs.map((d: { id: number }) => d.id);
    expect(ids).not.toContain(first);
    expect(ids).not.toContain(second);
    expect(ids).toHaveLength(10);
  });

  it("filters by radius once I share a location, and reports rounded distance", async () => {
    const u = await signup();
    await api().patch("/api/dogs/me").set(bearer(u)).send({ location: AUSTIN }).expect(200);

    const near = await api().get("/api/dogs/discover?radiusKm=50").set(bearer(u)).expect(200);
    expect(near.body.dogs.map((d: { city: string }) => d.city)).toEqual(["Austin"]);
    expect(near.body.dogs[0].distanceKm).toBe(1);

    const texas = await api().get("/api/dogs/discover?radiusKm=400").set(bearer(u)).expect(200);
    expect(texas.body.dogs.map((d: { city: string }) => d.city).sort()).toEqual(["Austin", "Dallas"]);
    const dallas = texas.body.dogs.find((d: { city: string }) => d.city === "Dallas");
    expect(dallas.distanceKm).toBeGreaterThan(280);
    expect(dallas.distanceKm).toBeLessThan(300);
  });

  it("ignores the radius when I have no location", async () => {
    const u = await signup();
    const res = await api().get("/api/dogs/discover?radiusKm=10").set(bearer(u)).expect(200);
    expect(res.body.dogs).toHaveLength(12);
    expect(res.body.dogs[0].distanceKm).toBeNull();
  });

  it("filters by gender and age", async () => {
    const u = await signup();
    const res = await api().get("/api/dogs/discover?gender=female&minAge=3&maxAge=3").set(bearer(u)).expect(200);
    expect(res.body.dogs.map((d: { name: string }) => d.name).sort()).toEqual(["Coco", "Luna", "Pebbles"]);
    await api().get("/api/dogs/discover?gender=cat").set(bearer(u)).expect(400);
    await api().get("/api/dogs/discover?cursor=garbage").set(bearer(u)).expect(400);
  });

  it("lists Mastiff (priority) dogs first", async () => {
    const viewer = await signup();
    const vip = await signup({ dogName: "VIP" });
    await setPlan(vip, "mastiff");
    const res = await api().get("/api/dogs/discover?limit=3").set(bearer(viewer)).expect(200);
    expect(res.body.dogs[0].id).toBe(vip.me.dog.id);
  });
});

describe("profile", () => {
  it("updates fields partially and validates", async () => {
    const u = await signup();
    const res = await api().patch("/api/dogs/me").set(bearer(u)).send({ bio: "New bio", age: 7 }).expect(200);
    expect(res.body.dog).toMatchObject({ bio: "New bio", age: 7, name: u.me.dog.name });
    await api().patch("/api/dogs/me").set(bearer(u)).send({ age: 99 }).expect(400);
    await api().patch("/api/dogs/me").set(bearer(u)).send({}).expect(400);
  });

  it("uploads a real image and rejects anything else", async () => {
    const u = await signup();
    // 1x1 transparent PNG
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
      "base64",
    );
    const ok = await api().post("/api/dogs/me/photo").set(bearer(u)).attach("photo", png, "dog.png").expect(200);
    expect(ok.body.dog.photoUrl).toMatch(/^\/uploads\/dogs\/\d+\/[0-9a-f-]+\.png$/);
    await api().get(ok.body.dog.photoUrl).expect(200);

    const bad = await api()
      .post("/api/dogs/me/photo")
      .set(bearer(u))
      .attach("photo", Buffer.from("<svg onload=alert(1)>"), { filename: "x.png", contentType: "image/png" })
      .expect(400);
    expect(bad.body.error.message).toMatch(/JPEG, PNG or WebP/);

    const reset = await api().post("/api/dogs/me/avatar").set(bearer(u)).expect(200);
    expect(reset.body.dog.photoUrl).toMatch(/^\/api\/avatars\/.+\.svg$/);
    const svg = await api().get(reset.body.dog.photoUrl).expect(200);
    expect(svg.headers["content-type"]).toContain("image/svg+xml");
    expect(svg.headers["cache-control"]).toContain("immutable");
  });
});
