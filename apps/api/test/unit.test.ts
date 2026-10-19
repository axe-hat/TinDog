import { describe, expect, it } from "vitest";
import { boundingBox, haversineKm } from "../src/lib/geo.js";
import { decodeCursor, encodeCursor } from "../src/lib/cursor.js";
import { hashPassword, verifyPassword } from "../src/lib/passwords.js";
import { dogAvatarSvg } from "../src/lib/avatar.js";
import { sniffImageType } from "../src/storage/index.js";
import { utcDayBounds } from "../src/modules/usage.js";
import { stableUuid } from "../src/lib/stableId.js";

describe("geo", () => {
  const austin = { lat: 30.2672, lng: -97.7431 };
  const dallas = { lat: 32.7767, lng: -96.797 };

  it("computes great-circle distance", () => {
    expect(haversineKm(austin, dallas)).toBeGreaterThan(280);
    expect(haversineKm(austin, dallas)).toBeLessThan(300);
    expect(haversineKm(austin, austin)).toBe(0);
  });

  it("bounding box contains every point within the radius", () => {
    const box = boundingBox(austin, 300);
    expect(dallas.lat).toBeGreaterThanOrEqual(box.minLat);
    expect(dallas.lat).toBeLessThanOrEqual(box.maxLat);
    expect(dallas.lng).toBeGreaterThanOrEqual(box.minLng);
    expect(dallas.lng).toBeLessThanOrEqual(box.maxLng);
  });

  it("bounding box can cross the antimeridian", () => {
    expect(boundingBox({ lat: 0, lng: 179.5 }, 200).maxLng).toBeGreaterThan(180);
  });
});

describe("cursor", () => {
  it("round-trips and rejects tampering", () => {
    const c = encodeCursor({ t: "2026-01-01T00:00:00.000Z", id: 42 });
    expect(decodeCursor(c, { t: "string", id: "number" })).toEqual({ t: "2026-01-01T00:00:00.000Z", id: 42 });
    expect(() => decodeCursor("not-a-cursor", { t: "string", id: "number" })).toThrow("Invalid cursor");
    expect(() => decodeCursor(encodeCursor({ t: 1, id: 2 }), { t: "string", id: "number" })).toThrow();
  });
});

describe("passwords", () => {
  it("hashes with a random salt and verifies", async () => {
    const a = await hashPassword("hunter22-long");
    const b = await hashPassword("hunter22-long");
    expect(a).not.toBe(b);
    expect(await verifyPassword("hunter22-long", a)).toBe(true);
    expect(await verifyPassword("wrong-password", a)).toBe(false);
    expect(await verifyPassword("x", "garbage")).toBe(false);
  });
});

describe("avatar", () => {
  it("is deterministic per seed", () => {
    expect(dogAvatarSvg("rex")).toBe(dogAvatarSvg("rex"));
    expect(dogAvatarSvg("rex")).toMatch(/^<svg/);
  });
});

describe("image sniffing", () => {
  it("detects by magic bytes, not by name", () => {
    expect(sniffImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))?.mime).toBe("image/jpeg");
    expect(sniffImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.mime).toBe("image/png");
    expect(sniffImageType(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
  });
});

describe("quota day", () => {
  it("rolls over at UTC midnight", () => {
    const { start, end } = utcDayBounds(new Date("2026-03-10T23:59:59Z"));
    expect(start.toISOString()).toBe("2026-03-10T00:00:00.000Z");
    expect(end.toISOString()).toBe("2026-03-11T00:00:00.000Z");
  });
});

describe("stableUuid", () => {
  it("is a valid version-5 UUID that only depends on its name", () => {
    const id = stableUuid("demo-reply:42");
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(stableUuid("demo-reply:42")).toBe(id);
    expect(stableUuid("demo-reply:43")).not.toBe(id);
  });
});
