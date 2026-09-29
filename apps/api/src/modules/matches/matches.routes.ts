import { Router } from "express";
import { z } from "zod";
import { messagesQuerySchema, sendMessageSchema } from "@tindog/shared";
import { idParam, parse } from "../../lib/validate.js";
import { auth, requireAuth } from "../../middleware/auth.js";
import { rateLimit } from "../../middleware/rateLimit.js";
import { currentPlan } from "../plans/plans.service.js";
import * as service from "./matches.service.js";

export const matchesRouter = Router();
matchesRouter.use(requireAuth);

// Anti-spam burst limit, separate from the plan's daily message quota.
const messageLimiter = rateLimit({ keyPrefix: "msg", points: 30, durationSec: 60, key: (req) => `u${req.auth?.userId}` });

matchesRouter.get("/", async (req, res) => {
  const { cursor } = parse(z.object({ cursor: z.string().max(200).optional() }), req.query);
  res.json(await service.listMatches(auth(req).dogId, cursor));
});

matchesRouter.get("/:id/messages", async (req, res) => {
  res.json(await service.getThread(auth(req).dogId, idParam(req.params.id), parse(messagesQuerySchema, req.query)));
});

matchesRouter.post("/:id/messages", messageLimiter, async (req, res) => {
  const { userId, dogId } = auth(req);
  const input = parse(sendMessageSchema, req.body);
  const message = await service.sendMessage(dogId, await currentPlan(userId), idParam(req.params.id), input);
  res.status(201).json({ message });
});

matchesRouter.delete("/:id", async (req, res) => {
  await service.unmatch(auth(req).dogId, idParam(req.params.id));
  res.status(204).end();
});
