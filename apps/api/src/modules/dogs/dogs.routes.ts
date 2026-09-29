import { Router } from "express";
import multer from "multer";
import { discoverQuerySchema, profileUpdateSchema } from "@tindog/shared";
import { parse } from "../../lib/validate.js";
import { badRequest } from "../../lib/errors.js";
import { AVATAR_SEED_RE, dogAvatarSvg } from "../../lib/avatar.js";
import { auth, requireAuth } from "../../middleware/auth.js";
import { rateLimit } from "../../middleware/rateLimit.js";
import { toMyDog } from "../dogMapper.js";
import * as service from "./dogs.service.js";

export const dogsRouter = Router();

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
const uploadLimiter = rateLimit({ keyPrefix: "upload", points: 20, durationSec: 3600, key: (req) => `u${req.auth?.userId}` });

dogsRouter.get("/discover", requireAuth, async (req, res) => {
  const { dogId } = auth(req);
  const query = parse(discoverQuerySchema, req.query);
  void service.touchActivity(dogId);
  res.json(await service.discover(dogId, query));
});

dogsRouter.get("/me", requireAuth, async (req, res) => {
  res.json({ dog: toMyDog(await service.getDog(auth(req).dogId)) });
});

dogsRouter.patch("/me", requireAuth, async (req, res) => {
  res.json({ dog: await service.updateProfile(auth(req).dogId, parse(profileUpdateSchema, req.body)) });
});

dogsRouter.post("/me/photo", requireAuth, uploadLimiter, upload.single("photo"), async (req, res) => {
  if (!req.file) throw badRequest('Attach an image in the "photo" field');
  res.json({ dog: await service.setPhoto(auth(req).dogId, req.file.buffer) });
});

dogsRouter.post("/me/avatar", requireAuth, async (req, res) => {
  res.json({ dog: await service.newAvatar(auth(req).dogId) });
});

// Public, immutable, CDN-cacheable generated avatars.
export const avatarsRouter = Router();
avatarsRouter.get("/:file", (req, res) => {
  const seed = req.params.file.replace(/\.svg$/, "");
  if (!AVATAR_SEED_RE.test(seed)) throw badRequest("Invalid avatar");
  res.setHeader("Content-Type", "image/svg+xml");
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.send(dogAvatarSvg(seed));
});
