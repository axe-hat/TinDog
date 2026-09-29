import type { z } from "zod";
import { badRequest } from "./errors.js";

/** Parse untrusted input with a zod schema or throw a 400 listing every issue. */
export function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issues = result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    throw badRequest(issues[0]?.message ?? "Invalid request", issues);
  }
  return result.data;
}

export function idParam(raw: string | string[] | undefined): number {
  if (Array.isArray(raw)) throw badRequest("Invalid id");
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id <= 0) throw badRequest("Invalid id");
  return id;
}
