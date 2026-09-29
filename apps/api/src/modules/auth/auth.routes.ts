import { Router, type Response } from "express";
import { loginSchema, signupSchema, type AuthResponse } from "@tindog/shared";
import { config } from "../../config.js";
import { parse } from "../../lib/validate.js";
import { auth, requireAuth } from "../../middleware/auth.js";
import { loginGuard, signupLimiter } from "../../middleware/rateLimit.js";
import { AppError } from "../../lib/errors.js";
import { pool } from "../../db/pool.js";
import * as service from "./auth.service.js";

export const authRouter = Router();

const REFRESH_COOKIE = "tindog_rt";

// The refresh token lives only in an httpOnly cookie scoped to /api/auth, so
// page scripts (and any XSS) can never read it. The short-lived access token
// is kept in memory by the client.
function sendSession(res: Response, session: service.Session, status = 200) {
  res.cookie(REFRESH_COOKIE, session.refreshToken, {
    httpOnly: true,
    secure: config.isProd,
    sameSite: "strict",
    path: "/api/auth",
    maxAge: config.REFRESH_TOKEN_TTL_DAYS * 86_400_000,
  });
  const body: AuthResponse = { accessToken: session.accessToken, expiresIn: config.ACCESS_TOKEN_TTL_SECONDS, me: session.me };
  res.status(status).json(body);
}

authRouter.post("/signup", signupLimiter, async (req, res) => {
  sendSession(res, await service.signup(parse(signupSchema, req.body)), 201);
});

authRouter.post("/login", loginGuard.check, async (req, res) => {
  const { email, password } = parse(loginSchema, req.body);
  try {
    const session = await service.login(email, password);
    await loginGuard.reset(req);
    sendSession(res, session);
  } catch (err) {
    if (err instanceof AppError && err.status === 401) await loginGuard.recordFailure(req);
    throw err;
  }
});

authRouter.post("/refresh", async (req, res) => {
  sendSession(res, await service.refresh(req.cookies?.[REFRESH_COOKIE]));
});

authRouter.post("/logout", async (req, res) => {
  await service.logout(req.cookies?.[REFRESH_COOKIE]);
  res.clearCookie(REFRESH_COOKIE, { path: "/api/auth" });
  res.status(204).end();
});

authRouter.get("/me", requireAuth, async (req, res) => {
  res.json(await service.loadMe(pool, auth(req).userId));
});
