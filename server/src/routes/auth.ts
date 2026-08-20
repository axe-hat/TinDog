import { Router } from "express";
import bcrypt from "bcryptjs";
import { db } from "../db.js";
import { signToken, requireAuth } from "../auth.js";
import { dogAvatarSvg } from "../avatar.js";
import type { DogRow, UserRow } from "../types.js";

export const authRouter = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

authRouter.post("/signup", (req, res) => {
  const { email, password, dogName, breed, city } = req.body ?? {};
  if (!EMAIL_RE.test(String(email || ""))) {
    return res.status(400).json({ error: "A valid email is required" });
  }
  if (typeof password !== "string" || password.length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters" });
  }
  if (!dogName || String(dogName).trim().length === 0) {
    return res.status(400).json({ error: "Your dog needs a name" });
  }

  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (existing) {
    return res.status(409).json({ error: "That email is already registered" });
  }

  const hash = bcrypt.hashSync(password, 10);
  const info = db
    .prepare("INSERT INTO users (email, password) VALUES (?, ?)")
    .run(String(email).toLowerCase(), hash);
  const userId = Number(info.lastInsertRowid);

  const name = String(dogName).trim();
  db.prepare(
    `INSERT INTO dogs (user_id, name, breed, city, bio, photo, is_demo)
     VALUES (?, ?, ?, ?, ?, ?, 0)`
  ).run(
    userId,
    name,
    String(breed || "Mixed breed").trim(),
    String(city || "").trim(),
    `Hi, I'm ${name}! Swipe right if you want to be my best friend.`,
    dogAvatarSvg(name + userId)
  );

  const token = signToken({ id: userId, email: String(email).toLowerCase() });
  return res.status(201).json({ token, email: String(email).toLowerCase() });
});

authRouter.post("/login", (req, res) => {
  const { email, password } = req.body ?? {};
  const user = db
    .prepare("SELECT * FROM users WHERE email = ?")
    .get(String(email || "").toLowerCase()) as UserRow | undefined;
  if (!user || !bcrypt.compareSync(String(password || ""), user.password)) {
    return res.status(401).json({ error: "Invalid email or password" });
  }
  const token = signToken({ id: user.id, email: user.email });
  return res.json({ token, email: user.email });
});

authRouter.get("/me", requireAuth, (req, res) => {
  const dog = db
    .prepare("SELECT * FROM dogs WHERE user_id = ?")
    .get(req.user!.id) as DogRow | undefined;
  return res.json({
    email: req.user!.email,
    dog: dog
      ? {
          id: dog.id,
          name: dog.name,
          breed: dog.breed,
          age: dog.age,
          gender: dog.gender,
          city: dog.city,
          bio: dog.bio,
          photo: dog.photo,
        }
      : null,
  });
});
