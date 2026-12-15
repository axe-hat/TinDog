// Smoke test for a RUNNING TinDog deployment: the built API (serving the web
// app) plus at least one worker, with demo dogs seeded. Exercises the real
// HTTP, WebSocket and background-job paths end to end.
//
//   node scripts/smoke.mjs http://localhost:4300
//
// Exits non-zero if any check fails. CI runs it against dist/ after the build.
import { io } from "socket.io-client";

const base = (process.argv[2] ?? "http://localhost:4300").replace(/\/$/, "");
let failures = 0;
const ok = (cond, label) => { console.log(`${cond ? "PASS" : "FAIL"}  ${label}`); if (!cond) failures++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(method, path, { token, body, cookie } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = null; }
  return { status: res.status, headers: res.headers, json, text };
}
function nextEvent(sock, ev, ms = 5000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout " + ev)), ms);
    sock.once(ev, (p) => { clearTimeout(t); resolve(p); });
  });
}

// ops endpoints + security headers
let r = await call("GET", "/healthz"); ok(r.status === 200, "healthz 200");
r = await call("GET", "/readyz"); ok(r.status === 200 && r.json.postgres === "fulfilled" && r.json.redis === "fulfilled", "readyz: postgres + redis ready");
r = await call("GET", "/"); ok(r.status === 200 && r.text.includes('<div id="root">'), "web app served at /");
const csp = r.headers.get("content-security-policy") || "";
ok(csp.includes("default-src 'self'") && !csp.includes("upgrade-insecure-requests"), "helmet CSP header as configured");
ok(r.headers.get("x-content-type-options") === "nosniff", "helmet nosniff header");
const asset = (r.text.match(/\/assets\/[^"]+\.js/) || [])[0];
r = await call("GET", asset); ok(r.status === 200 && /immutable/.test(r.headers.get("cache-control") || ""), "hashed JS asset served immutable");
r = await call("GET", "/matches/123"); ok(r.status === 200 && r.text.includes('<div id="root">'), "SPA fallback for client routes");
r = await call("GET", "/api/docs/"); ok(r.status === 200 && r.text.includes("swagger"), "Swagger UI served");
r = await call("GET", "/metrics"); ok(r.status === 200 && r.text.includes("http_request"), "Prometheus metrics");

// accounts
const email = `e2e-${Date.now()}@example.com`;
r = await call("POST", "/api/auth/signup", { body: { email, password: "correct-horse-battery", dogName: "Biscuit", breed: "Corgi", city: "" } });
ok(r.status === 201 && r.json.accessToken, "signup 201");
const token = r.json.accessToken; const myDog = r.json.me.dog.id;
r = await call("POST", "/api/auth/login", { body: { email, password: "wrong-password!" } }); ok(r.status === 401, "wrong password 401");
r = await call("POST", "/api/auth/login", { body: { email, password: "correct-horse-battery" } });
ok(r.status === 200, "login 200");
const cookie = (r.headers.get("set-cookie") || "").split(";")[0];
r = await call("POST", "/api/auth/refresh", { cookie }); ok(r.status === 200 && r.json.accessToken, "refresh token rotation");

// realtime socket
const sock = io(base, { transports: ["websocket"], auth: { token }, reconnection: false });
await nextEvent(sock, "connect"); ok(true, "websocket connected with access token");

// discover + match a demo dog
r = await call("GET", "/api/dogs/discover?limit=20", { token }); ok(r.status === 200 && r.json.dogs.length > 0, `discover deck (${r.json?.dogs?.length} dogs)`);
// Real dogs only match once they like back; seeded demo dogs match at once with an opener.
let demo = null;
let matchId = null;
for (const dog of r.json.dogs.slice(0, 10)) {
  const s = await call("POST", "/api/swipes", { token, body: { targetId: dog.id, liked: true } });
  if (s.status === 200 && s.json.matched) { demo = dog; matchId = s.json.match.id; ok(!!s.json.match.lastMessage, `like ${dog.name} -> match with opener`); break; }
}
if (!matchId) { ok(false, "no demo dog matched (seed demo dogs first)"); process.exit(1); }

// message + worker reply via BullMQ, delivered over the socket
const incoming = [];
sock.on("message:new", (m) => incoming.push(m));
r = await call("POST", `/api/matches/${matchId}/messages`, { token, body: { body: "Fetch later?", clientId: crypto.randomUUID() } });
ok(r.status === 201, "send message 201");
for (let i = 0; i < 50 && !incoming.some((m) => m.senderId === demo.id); i++) await sleep(100);
ok(incoming.some((m) => m.senderId === myDog), "own message echoed over socket");
ok(incoming.some((m) => m.senderId === demo.id), "worker's demo reply delivered over socket");
r = await call("GET", `/api/matches/${matchId}/messages`, { token });
ok(r.status === 200 && r.json.messages.length === 3, `thread has opener, message, one reply (${r.json?.messages?.length})`);

// unmatch -> match:removed
const removed = nextEvent(sock, "match:removed");
r = await call("DELETE", `/api/matches/${matchId}`, { token }); ok(r.status === 204, "unmatch 204");
ok((await removed).matchId === matchId, "match:removed delivered over socket");
r = await call("GET", "/api/matches", { token }); ok(r.status === 200 && r.json.matches.length === 0, "match list empty after unmatch");

// validation + auth
r = await call("POST", "/api/swipes", { token, body: { targetId: "x", liked: true } }); ok(r.status === 400, "bad swipe body 400");
r = await call("GET", "/api/matches"); ok(r.status === 401, "no token 401");

sock.close();
console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
