import express, { Router } from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { pinoHttp } from "pino-http";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import swaggerUi from "swagger-ui-dist";
import { config } from "./config.js";
import { logger } from "./logger.js";
import { pool } from "./db/pool.js";
import { redis } from "./redis.js";
import { localUploadDir } from "./storage/index.js";
import { openApiDocument } from "./openapi.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import { globalLimiter } from "./middleware/rateLimit.js";
import { metricsMiddleware, registry } from "./middleware/metrics.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { avatarsRouter, dogsRouter } from "./modules/dogs/dogs.routes.js";
import { swipesRouter } from "./modules/swipes/swipes.routes.js";
import { matchesRouter } from "./modules/matches/matches.routes.js";
import { plansRouter } from "./modules/plans/plans.routes.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const webDist = path.resolve(here, "../../web/dist");

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.TRUST_PROXY);

  const photoOrigin = config.S3_PUBLIC_URL ? new URL(config.S3_PUBLIC_URL).origin : null;
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          "default-src": ["'self'"],
          "img-src": ["'self'", "data:", "blob:", ...(photoOrigin ? [photoOrigin] : [])],
          "connect-src": ["'self'", "ws:", "wss:"],
          "style-src": ["'self'", "'unsafe-inline'"],
          // TLS is terminated at the load balancer; forcing https here would break
          // plain-HTTP deployments (local compose, LAN demos) and http photo origins.
          "upgrade-insecure-requests": null,
        },
      },
      crossOriginResourcePolicy: { policy: "same-site" },
    }),
  );

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const id = (req.headers["x-request-id"] as string | undefined)?.slice(0, 64) || randomUUID();
        res.setHeader("X-Request-Id", id);
        return id;
      },
      autoLogging: { ignore: (req) => req.url === "/healthz" || req.url === "/readyz" || req.url === "/metrics" },
    }),
  );
  app.use(metricsMiddleware);

  // ---- Ops endpoints (no auth, not rate limited) ----
  app.get("/healthz", (_req, res) => void res.json({ status: "ok" }));
  app.get("/readyz", async (_req, res) => {
    const [db, cache] = await Promise.allSettled([pool.query("SELECT 1"), redis.ping()]);
    const ready = db.status === "fulfilled" && cache.status === "fulfilled";
    res.status(ready ? 200 : 503).json({ status: ready ? "ready" : "degraded", postgres: db.status, redis: cache.status });
  });
  app.get("/metrics", async (_req, res) => {
    res.setHeader("Content-Type", registry.contentType);
    res.send(await registry.metrics());
  });

  // ---- API ----
  const api = Router();
  api.use(express.json({ limit: "32kb" }));
  api.use(cookieParser());
  api.use((req, res, next) => {
    // Credentialed CORS for configured origins only. Same-origin deployments never need it.
    const origin = req.headers.origin;
    if (origin && config.corsOrigins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Vary", "Origin");
      if (req.method === "OPTIONS") {
        res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization,X-Request-Id");
        res.setHeader("Access-Control-Max-Age", "600");
        return void res.status(204).end();
      }
    }
    next();
  });
  api.use(globalLimiter);

  api.use("/auth", authRouter);
  api.use("/plans", plansRouter);
  api.use("/dogs", dogsRouter);
  api.use("/avatars", avatarsRouter);
  api.use("/swipes", swipesRouter);
  api.use("/matches", matchesRouter);

  api.get("/openapi.json", (_req, res) => void res.json(openApiDocument));
  api.get("/docs", (req, res, next) => (req.originalUrl.split("?")[0]!.endsWith("/") ? next() : res.redirect(301, "/api/docs/")));
  api.get("/docs/swagger-initializer.js", (_req, res) => {
    res.type("application/javascript").send(
      `window.onload = () => { window.ui = SwaggerUIBundle({ url: "/api/openapi.json", dom_id: "#swagger-ui" }); };`,
    );
  });
  api.use("/docs", express.static(swaggerUi.getAbsoluteFSPath(), { index: "index.html" }));
  api.use(notFoundHandler);

  app.use("/api", api);

  if (config.STORAGE_DRIVER === "local") {
    app.use("/uploads", express.static(localUploadDir, { maxAge: "365d", immutable: true, fallthrough: false }));
  }

  // ---- Web client (production build, single-origin deployments) ----
  if (fs.existsSync(path.join(webDist, "index.html"))) {
    // Content-hashed bundles never change, so cache them forever; everything else briefly.
    app.use("/assets", express.static(path.join(webDist, "assets"), { maxAge: "365d", immutable: true }));
    app.use(express.static(webDist, { index: false, maxAge: "1h" }));
    app.get(/^\/(?!api\/|socket\.io\/).*/, (_req, res) => void res.sendFile(path.join(webDist, "index.html")));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
