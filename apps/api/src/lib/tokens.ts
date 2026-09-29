import jwt from "jsonwebtoken";
import { createHash, randomBytes } from "node:crypto";
import { config } from "../config.js";

export interface AccessClaims {
  sub: string; // user id
  dog: number; // the user's dog id
  // The plan is deliberately NOT a claim: it is read from the database where
  // it matters, so an upgrade takes effect immediately.
}

export function signAccessToken(claims: AccessClaims): string {
  return jwt.sign(claims, config.JWT_ACCESS_SECRET, {
    algorithm: "HS256",
    expiresIn: config.ACCESS_TOKEN_TTL_SECONDS,
    issuer: "tindog",
  });
}

export function verifyAccessToken(token: string): AccessClaims {
  const payload = jwt.verify(token, config.JWT_ACCESS_SECRET, { algorithms: ["HS256"], issuer: "tindog" });
  if (typeof payload === "string" || typeof payload.sub !== "string" || typeof payload.dog !== "number") {
    throw new Error("malformed token");
  }
  return { sub: payload.sub, dog: payload.dog };
}

/** Opaque refresh token; only its SHA-256 is stored, so a DB leak cannot mint sessions. */
export function newRefreshToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashRefreshToken(token) };
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
