import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { api, bearer, closeAll, resetDb, signup } from "./helpers.js";

beforeEach(() => resetDb());
afterAll(() => closeAll());

describe("signup / login", () => {
  it("creates an account, a dog and a session", async () => {
    const u = await signup({ dogName: "Biscuit" });
    expect(u.token).toBeTruthy();
    expect(u.cookie).toMatch(/^tindog_rt=/);
    expect(u.me.dog.name).toBe("Biscuit");
    expect(u.me.plan).toBe("chihuahua");
    expect(u.me.usage).toMatchObject({ matchesToday: 0, messagesToday: 0, matchesPerDay: 5, messagesPerDay: 10 });

    const me = await api().get("/api/auth/me").set(bearer(u)).expect(200);
    expect(me.body.email).toBe(u.email);
  });

  it("sets the refresh cookie httpOnly, strict and scoped to /api/auth", async () => {
    const res = await api()
      .post("/api/auth/signup")
      .send({ email: "cookie@example.com", password: "long-enough-pw", dogName: "Pip" })
      .expect(201);
    const cookie = String(res.headers["set-cookie"]?.[0]);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain("Path=/api/auth");
    expect(res.body.refreshToken).toBeUndefined();
  });

  it("rejects duplicate emails case-insensitively", async () => {
    await signup({ email: "twin@example.com" });
    const res = await api()
      .post("/api/auth/signup")
      .send({ email: "TWIN@example.com", password: "long-enough-pw", dogName: "Copy" })
      .expect(409);
    expect(res.body.error.code).toBe("conflict");
  });

  it("validates input with field-level details", async () => {
    const res = await api().post("/api/auth/signup").send({ email: "nope", password: "short", dogName: "" }).expect(400);
    expect(res.body.error.code).toBe("bad_request");
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(["email", "password", "dogName"]));
  });

  it("logs in with the right password only", async () => {
    const u = await signup();
    await api().post("/api/auth/login").send({ email: u.email.toUpperCase(), password: u.password }).expect(200);
    const bad = await api().post("/api/auth/login").send({ email: u.email, password: "wrong-password" }).expect(401);
    expect(bad.body.error.message).toBe("Invalid email or password");
    await api().post("/api/auth/login").send({ email: "ghost@example.com", password: "whatever-pw" }).expect(401);
  });

  it("never locks out a user who keeps logging in successfully", async () => {
    const u = await signup();
    for (let i = 0; i < 15; i++) {
      await api().post("/api/auth/login").send({ email: u.email, password: u.password }).expect(200);
    }
  });

  it("locks an IP+email out after 10 failed attempts, even for the right password", async () => {
    const u = await signup();
    for (let i = 0; i < 10; i++) {
      await api().post("/api/auth/login").send({ email: u.email, password: "wrong-password" }).expect(401);
    }
    const res = await api().post("/api/auth/login").send({ email: u.email, password: u.password }).expect(429);
    expect(res.headers["retry-after"]).toBeDefined();
    // Other accounts from the same IP are unaffected.
    const other = await signup();
    await api().post("/api/auth/login").send({ email: other.email, password: other.password }).expect(200);
  });

  it("rejects missing and forged access tokens", async () => {
    await api().get("/api/auth/me").expect(401);
    await api().get("/api/auth/me").set("Authorization", "Bearer abc.def.ghi").expect(401);
  });
});

describe("refresh token rotation", () => {
  it("rotates on every use", async () => {
    const u = await signup();
    const r1 = await api().post("/api/auth/refresh").set("Cookie", u.cookie).expect(200);
    const next = String(r1.headers["set-cookie"]?.[0]).split(";")[0]!;
    expect(next).not.toBe(u.cookie);
    expect(r1.body.accessToken).toBeTruthy();
    await api().post("/api/auth/refresh").set("Cookie", next).expect(200);
  });

  it("revokes the whole family when a used token is replayed", async () => {
    const u = await signup();
    const r1 = await api().post("/api/auth/refresh").set("Cookie", u.cookie).expect(200);
    const legit = String(r1.headers["set-cookie"]?.[0]).split(";")[0]!;

    // Attacker replays the original (already-rotated) token...
    await api().post("/api/auth/refresh").set("Cookie", u.cookie).expect(401);
    // ...which also kills the legitimate user's current token.
    await api().post("/api/auth/refresh").set("Cookie", legit).expect(401);
  });

  it("logout revokes the session", async () => {
    const u = await signup();
    await api().post("/api/auth/logout").set("Cookie", u.cookie).expect(204);
    await api().post("/api/auth/refresh").set("Cookie", u.cookie).expect(401);
  });
});

describe("plans", () => {
  it("serves the catalogue and switches plans", async () => {
    const plans = await api().get("/api/plans").expect(200);
    expect(plans.body.plans.map((p: { id: string }) => p.id)).toEqual(["chihuahua", "labrador", "mastiff"]);

    const u = await signup();
    const res = await api().put("/api/plans/current").set(bearer(u)).send({ plan: "labrador" }).expect(200);
    expect(res.body.plan).toBe("labrador");
    expect(res.body.usage.matchesPerDay).toBeNull();
    await api().put("/api/plans/current").set(bearer(u)).send({ plan: "platinum" }).expect(400);
  });
});

describe("ops endpoints", () => {
  it("reports readiness and metrics, and tags responses with a request id", async () => {
    const ready = await api().get("/readyz").expect(200);
    expect(ready.body).toMatchObject({ status: "ready", postgres: "fulfilled", redis: "fulfilled" });
    const metrics = await api().get("/metrics").expect(200);
    expect(metrics.text).toContain("http_request_duration_seconds");
    const res = await api().get("/api/plans").set("X-Request-Id", "trace-123");
    expect(res.headers["x-request-id"]).toBe("trace-123");
  });

  it("returns JSON 404s and 400s for bad JSON", async () => {
    const nf = await api().get("/api/nope").expect(404);
    expect(nf.body.error.code).toBe("not_found");
    const bad = await api().post("/api/auth/login").set("Content-Type", "application/json").send("{bad").expect(400);
    expect(bad.body.error.code).toBe("bad_json");
  });

  it("serves Swagger UI without a redirect loop", async () => {
    await api().get("/api/docs").expect(301).expect("Location", "/api/docs/");
    const page = await api().get("/api/docs/").expect(200);
    expect(page.text).toContain("swagger-ui");
    await api().get("/api/docs/swagger-initializer.js").expect(200).expect(/openapi\.json/);
  });

  it("does not force https upgrades in the CSP", async () => {
    const res = await api().get("/api/plans");
    expect(res.headers["content-security-policy"]).not.toContain("upgrade-insecure-requests");
  });

  it("serves the OpenAPI document", async () => {
    const res = await api().get("/api/openapi.json").expect(200);
    expect(res.body.openapi).toBe("3.1.0");
    expect(res.body.paths["/swipes"].post.requestBody).toBeDefined();
  });
});
