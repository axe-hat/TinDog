import { badRequest } from "./errors.js";

// Opaque keyset-pagination cursors: base64url(JSON). Clients treat them as
// strings; the server validates the shape on the way back in.

export function encodeCursor(value: Record<string, string | number>): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

export function decodeCursor<T extends Record<string, string | number>>(
  raw: string | undefined,
  keys: { [K in keyof T]: "string" | "number" },
): T | null {
  if (!raw) return null;
  try {
    const obj = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Record<string, unknown>;
    for (const [k, type] of Object.entries(keys)) {
      if (typeof obj[k] !== type) throw new Error(k);
    }
    return obj as T;
  } catch {
    throw badRequest("Invalid cursor");
  }
}
