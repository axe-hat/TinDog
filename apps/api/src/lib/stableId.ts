import { createHash } from "node:crypto";

/**
 * A UUID derived from a name (RFC 9562 version 5 layout, SHA-1 based), so the
 * same name always yields the same id. Used as an idempotency key for writes
 * that a retried background job may repeat.
 */
export function stableUuid(name: string): string {
  const h = createHash("sha1").update(`tindog:${name}`).digest();
  h[6] = (h[6]! & 0x0f) | 0x50; // version 5
  h[8] = (h[8]! & 0x3f) | 0x80; // RFC 4122 variant
  const hex = h.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
