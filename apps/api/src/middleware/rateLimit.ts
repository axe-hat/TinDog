import type { NextFunction, Request, Response } from "express";
import { RateLimiterMemory, RateLimiterRedis, type RateLimiterAbstract, RateLimiterRes } from "rate-limiter-flexible";
import { redis } from "../redis.js";
import { AppError } from "../lib/errors.js";
import { config } from "../config.js";

// Redis-backed so limits hold across every API instance. If Redis is briefly
// unavailable, the in-memory "insurance" limiter keeps protecting each node.

interface LimitOptions {
  keyPrefix: string;
  points: number;
  durationSec: number;
  key: (req: Request) => string;
}

function build(opts: LimitOptions): RateLimiterAbstract {
  return new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: `rl:${opts.keyPrefix}`,
    points: opts.points,
    duration: opts.durationSec,
    insuranceLimiter: new RateLimiterMemory({ points: opts.points, duration: opts.durationSec }),
  });
}

export function rateLimit(opts: LimitOptions) {
  const limiter = build(opts);
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const r = await limiter.consume(opts.key(req));
      res.setHeader("RateLimit-Remaining", String(r.remainingPoints));
      next();
    } catch (err) {
      if (err instanceof RateLimiterRes) {
        const retry = Math.ceil(err.msBeforeNext / 1000);
        res.setHeader("Retry-After", String(retry));
        return next(new AppError(429, "rate_limited", `Too many requests. Try again in ${retry}s.`));
      }
      next(err);
    }
  };
}

const ip = (req: Request) => req.ip ?? "unknown";

/** Broad per-IP ceiling for the whole API. */
export const globalLimiter = rateLimit({ keyPrefix: "global", points: 600, durationSec: 60, key: ip });

/** Account-creation ceiling per IP. */
export const signupLimiter = rateLimit({ keyPrefix: "signup", points: config.SIGNUP_LIMIT_PER_HOUR, durationSec: 60 * 60, key: ip });

/**
 * Brute-force protection for login: only FAILED attempts count, per IP+email,
 * so a legitimate user logging in repeatedly is never locked out.
 */
export function loginFailureGuard(opts = { points: 10, durationSec: 15 * 60 }) {
  const limiter = build({ keyPrefix: "login-fail", ...opts, key: ip });
  const keyOf = (req: Request) => `${ip(req)}:${String((req.body as { email?: unknown })?.email ?? "").toLowerCase()}`;
  return {
    /** Reject up front if this IP+email is already locked out. */
    check: async (req: Request, _res: Response, next: NextFunction) => {
      try {
        const state = await limiter.get(keyOf(req));
        if (state && state.consumedPoints >= opts.points) {
          const retry = Math.ceil(state.msBeforeNext / 1000);
          _res.setHeader("Retry-After", String(retry));
          return next(new AppError(429, "rate_limited", `Too many failed attempts. Try again in ${retry}s.`));
        }
        next();
      } catch (err) {
        next(err);
      }
    },
    recordFailure: (req: Request) => limiter.penalty(keyOf(req), 1).catch(() => undefined),
    reset: (req: Request) => limiter.delete(keyOf(req)).catch(() => undefined),
  };
}

export const loginGuard = loginFailureGuard();
