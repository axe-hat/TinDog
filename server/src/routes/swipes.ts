import { Router } from "express";
import { db } from "../db.js";
import { requireAuth } from "../auth.js";
import type { DogRow } from "../types.js";

export const swipesRouter = Router();

const OPENERS = [
  "Woof! You had me at hello. 🐾",
  "Is it just me or is there a spark? 🔥",
  "I already told my humans about you.",
  "Fetch a coffee sometime? ☕",
  "You seem like a good boy/girl. Let's play!",
  "New best friend unlocked. 🎾",
];

function myDog(userId: number): DogRow | undefined {
  return db.prepare("SELECT * FROM dogs WHERE user_id = ?").get(userId) as DogRow | undefined;
}

swipesRouter.post("/", requireAuth, (req, res) => {
  const me = myDog(req.user!.id);
  if (!me) return res.status(400).json({ error: "Create your dog profile first" });

  const targetId = parseInt(String(req.body?.targetId), 10);
  const liked = req.body?.liked ? 1 : 0;
  if (!Number.isInteger(targetId)) {
    return res.status(400).json({ error: "targetId is required" });
  }
  const target = db.prepare("SELECT * FROM dogs WHERE id = ?").get(targetId) as DogRow | undefined;
  if (!target || target.id === me.id) {
    return res.status(404).json({ error: "Dog not found" });
  }

  db.prepare(
    `INSERT INTO swipes (swiper_id, target_id, liked) VALUES (?, ?, ?)
     ON CONFLICT(swiper_id, target_id) DO UPDATE SET liked = excluded.liked`
  ).run(me.id, targetId, liked);

  let matched = false;
  if (liked) {
    // Reciprocal like from a real user, OR demo dogs always like back.
    const theirLike = db
      .prepare("SELECT liked FROM swipes WHERE swiper_id = ? AND target_id = ?")
      .get(targetId, me.id) as { liked: number } | undefined;
    const reciprocal = (theirLike && theirLike.liked === 1) || target.is_demo === 1;

    if (reciprocal) {
      const [a, b] = me.id < targetId ? [me.id, targetId] : [targetId, me.id];
      const existing = db
        .prepare("SELECT id FROM matches WHERE dog_a = ? AND dog_b = ?")
        .get(a, b) as { id: number } | undefined;
      if (!existing) {
        const info = db.prepare("INSERT INTO matches (dog_a, dog_b) VALUES (?, ?)").run(a, b);
        const matchId = Number(info.lastInsertRowid);
        // A warm opening line from the matched dog.
        const opener = OPENERS[Math.floor(Math.random() * OPENERS.length)];
        db.prepare("INSERT INTO messages (match_id, sender_id, body) VALUES (?, ?, ?)").run(
          matchId,
          targetId,
          opener
        );
      }
      matched = true;
    }
  }

  return res.json({
    matched,
    dog: matched
      ? { id: target.id, name: target.name, photo: target.photo, breed: target.breed }
      : null,
  });
});
