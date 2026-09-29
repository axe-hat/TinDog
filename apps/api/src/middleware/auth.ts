import type { NextFunction, Request, Response } from "express";
import { verifyAccessToken } from "../lib/tokens.js";
import { unauthorized } from "../lib/errors.js";

export interface AuthContext {
  userId: number;
  dogId: number;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) throw unauthorized();
  try {
    const claims = verifyAccessToken(header.slice(7));
    req.auth = { userId: Number(claims.sub), dogId: claims.dog };
  } catch {
    throw unauthorized("Invalid or expired access token");
  }
  next();
}

/** Narrow req.auth after requireAuth has run. */
export function auth(req: Request): AuthContext {
  if (!req.auth) throw unauthorized();
  return req.auth;
}
