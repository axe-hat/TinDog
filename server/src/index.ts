import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { db, initSchema } from "./db.js";
import { authRouter } from "./routes/auth.js";
import { dogsRouter } from "./routes/dogs.js";
import { swipesRouter } from "./routes/swipes.js";
import { matchesRouter } from "./routes/matches.js";
import { seedDemoDogs } from "./seed.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

initSchema();
seedDemoDogs(); // idempotent: only inserts demo dogs once

const app = express();
const PORT = Number(process.env.PORT || 4300);

const origins = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((s) => s.trim());
app.use(cors({ origin: origins, credentials: true }));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => {
  const dogs = db.prepare("SELECT COUNT(*) AS n FROM dogs").get() as { n: number };
  res.json({ ok: true, dogs: dogs.n });
});

// Static plan catalogue mirrors the landing-page pricing tiers.
app.get("/api/plans", (_req, res) => {
  res.json({
    plans: [
      { id: "chihuahua", name: "Chihuahua", price: 0, period: "mo", featured: false,
        features: ["5 Matches Per Day", "10 Messages Per Day", "Unlimited App Usage"], cta: "Sign up for free" },
      { id: "labrador", name: "Labrador", price: 15, period: "mo", featured: false,
        features: ["Unlimited Matches", "Unlimited Messages", "Unlimited App Usage"], cta: "Get started" },
      { id: "mastiff", name: "Mastiff", price: 29, period: "mo", featured: true,
        features: ["Priority Listing", "Unlimited Matches & Messages", "Unlimited App Usage"], cta: "Contact us" },
    ],
  });
});

app.use("/api/auth", authRouter);
app.use("/api/dogs", dogsRouter);
app.use("/api/swipes", swipesRouter);
app.use("/api/matches", matchesRouter);

// In production, serve the built React client + SPA fallback.
const clientDist = path.resolve(__dirname, "../../client/dist");
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/")) return next();
    res.sendFile(path.join(clientDist, "index.html"));
  });
}

app.listen(PORT, () => {
  console.log(`TinDog API listening on http://localhost:${PORT}`);
});
