import { Router } from "express";
import { PLANS, changePlanSchema } from "@tindog/shared";
import { parse } from "../../lib/validate.js";
import { auth, requireAuth } from "../../middleware/auth.js";
import { changePlan } from "./plans.service.js";

export const plansRouter = Router();

plansRouter.get("/", (_req, res) => {
  res.setHeader("Cache-Control", "public, max-age=300");
  res.json({ plans: PLANS });
});

plansRouter.put("/current", requireAuth, async (req, res) => {
  const { plan } = parse(changePlanSchema, req.body);
  res.json(await changePlan(auth(req).userId, plan));
});
