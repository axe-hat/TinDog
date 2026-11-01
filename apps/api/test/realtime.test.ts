import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { io as connect, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@tindog/shared";
import { attachSocketServer, type IoServer } from "../src/realtime/socket.js";
import { api, app, bearer, closeAll, resetDb, signup, type TestUser } from "./helpers.js";

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let server: http.Server;
let io: IoServer;
let url: string;
const sockets: ClientSocket[] = [];

beforeAll(async () => {
  server = http.createServer(app);
  io = attachSocketServer(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

beforeEach(async () => {
  sockets.splice(0).forEach((s) => s.disconnect());
  await resetDb();
});

afterAll(async () => {
  sockets.forEach((s) => s.disconnect());
  await new Promise<void>((resolve) => io.close(() => resolve()));
  await closeAll();
});

async function open(token: string): Promise<ClientSocket> {
  const socket: ClientSocket = connect(url, { transports: ["websocket"], auth: { token }, reconnection: false });
  sockets.push(socket);
  await new Promise<void>((resolve, reject) => {
    socket.once("connect", () => resolve());
    socket.once("connect_error", reject);
  });
  return socket;
}

function next<E extends keyof ServerToClientEvents>(socket: ClientSocket, event: E, timeoutMs = 3000) {
  return new Promise<Parameters<ServerToClientEvents[E]>[0]>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${event}`)), timeoutMs);
    socket.once(event, ((payload: Parameters<ServerToClientEvents[E]>[0]) => {
      clearTimeout(timer);
      resolve(payload);
    }) as never);
  });
}

async function mutualMatch(a: TestUser, b: TestUser): Promise<number> {
  await api().post("/api/swipes").set(bearer(a)).send({ targetId: b.me.dog.id, liked: true }).expect(200);
  const res = await api().post("/api/swipes").set(bearer(b)).send({ targetId: a.me.dog.id, liked: true }).expect(200);
  return res.body.match.id;
}

describe("realtime", () => {
  it("rejects sockets without a valid access token", async () => {
    await expect(open("not-a-token")).rejects.toThrow("unauthorized");
  });

  it("tells the first liker about the match the moment it happens", async () => {
    const a = await signup({ dogName: "Alpha" });
    const b = await signup({ dogName: "Bravo" });
    const socketA = await open(a.token);
    const incoming = next(socketA, "match:new");
    const matchId = await mutualMatch(a, b);
    const match = await incoming;
    expect(match.id).toBe(matchId);
    expect(match.dog.name).toBe("Bravo"); // A sees B's dog, not its own
  });

  it("delivers messages to the partner and echoes to the sender's other tabs", async () => {
    const a = await signup();
    const b = await signup();
    const matchId = await mutualMatch(a, b);
    const socketB = await open(b.token);
    const secondTabA = await open(a.token);

    const toB = next(socketB, "message:new");
    const toA = next(secondTabA, "message:new");
    await api().post(`/api/matches/${matchId}/messages`).set(bearer(a)).send({ body: "Woof!" }).expect(201);

    expect((await toB).body).toBe("Woof!");
    expect((await toA).senderId).toBe(a.me.dog.id);
  });

  it("relays typing only to the partner, and only for your own matches", async () => {
    const a = await signup();
    const b = await signup();
    const outsider = await signup();
    const matchId = await mutualMatch(a, b);
    const socketA = await open(a.token);
    const socketB = await open(b.token);
    const socketOutsider = await open(outsider.token);

    const typing = next(socketB, "typing");
    socketA.emit("typing", { matchId });
    expect(await typing).toEqual({ matchId, dogId: a.me.dog.id });

    // An outsider emitting typing for someone else's match reaches nobody.
    const leaked = next(socketB, "typing", 500);
    socketOutsider.emit("typing", { matchId });
    await expect(leaked).rejects.toThrow("timed out");
  });

  it("unmatch tells both owners and stops the typing relay", async () => {
    const a = await signup();
    const b = await signup();
    const matchId = await mutualMatch(a, b);
    const socketA = await open(a.token);
    const socketB = await open(b.token);

    // the cache-free membership check must see the match before and not after
    const before = next(socketB, "typing");
    socketA.emit("typing", { matchId });
    await before;

    const removedForA = next(socketA, "match:removed");
    const removedForB = next(socketB, "match:removed");
    await api().delete(`/api/matches/${matchId}`).set(bearer(a)).expect(204);
    expect(await removedForA).toEqual({ matchId });
    expect(await removedForB).toEqual({ matchId });

    await new Promise((r) => setTimeout(r, 1100)); // past the per-socket typing throttle
    const after = next(socketB, "typing", 500);
    socketA.emit("typing", { matchId });
    await expect(after).rejects.toThrow("timed out");
  });

  it("ignores typing floods faster than the client ever sends", async () => {
    const a = await signup();
    const b = await signup();
    const matchId = await mutualMatch(a, b);
    const socketA = await open(a.token);
    const socketB = await open(b.token);
    let received = 0;
    socketB.on("typing", () => (received += 1));
    for (let i = 0; i < 20; i++) socketA.emit("typing", { matchId });
    await new Promise((r) => setTimeout(r, 500));
    expect(received).toBe(1);
  });
});
