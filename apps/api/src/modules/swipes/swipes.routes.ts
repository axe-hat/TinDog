import { Router } from "express";
import { swipeSchema } from "@tindog/shared";
import { parse } from "../../lib/validate.js";
import { auth, requireAuth } from "../../middleware/auth.js";
import { rateLimit } from "../../middleware/rateLimit.js";
import { currentPlan } from "../plans/plans.service.js";
import { swipe } from "./swipes.service.js";

export const swipesRouter = Router();

const swipeLimiter = rateLimit({ keyPrefix: "swipe", points: 120, durationSec: 60, key: (req) => `u${req.auth?.userId}` });

swipesRouter.post("/", requireAuth, swipeLimiter, async (req, res) => {
  const { userId, dogId } = auth(req);
  const { targetId, liked } = parse(swipeSchema, req.body);
  res.json(await swipe(dogId, await currentPlan(userId), targetId, liked));
});
