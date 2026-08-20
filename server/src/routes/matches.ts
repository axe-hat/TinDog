import { Router } from "express";
import { db } from "../db.js";
import { requireAuth } from "../auth.js";
import type { DogRow } from "../types.js";

export const matchesRouter = Router();

const AUTO_REPLIES = [
  "Haha, tell me more! 🐶",
  "That's pawsome.",
  "Wanna meet at the dog park?",
  "You're barking up the right tree.",
  "My tail is wagging so hard right now.",
  "Treats on me next time. 🦴",
];

function myDog(userId: number): DogRow | undefined {
  return db.prepare("SELECT * FROM dogs WHERE user_id = ?").get(userId) as DogRow | undefined;
}

function otherDogId(matchRow: { dog_a: number; dog_b: number }, meId: number): number {
  return matchRow.dog_a === meId ? matchRow.dog_b : matchRow.dog_a;
}

// List my matches with the other dog + last message preview.
matchesRouter.get("/", requireAuth, (req, res) => {
  const me = myDog(req.user!.id);
  if (!me) return res.status(400).json({ error: "Create your dog profile first" });

  const rows = db
    .prepare("SELECT * FROM matches WHERE dog_a = ? OR dog_b = ? ORDER BY created_at DESC")
    .all(me.id, me.id) as Array<{ id: number; dog_a: number; dog_b: number; created_at: string }>;

  const matches = rows.map((m) => {
    const other = db.prepare("SELECT * FROM dogs WHERE id = ?").get(otherDogId(m, me.id)) as DogRow;
    const last = db
      .prepare("SELECT body, created_at FROM messages WHERE match_id = ? ORDER BY id DESC LIMIT 1")
      .get(m.id) as { body: string; created_at: string } | undefined;
    return {
      id: m.id,
      dog: { id: other.id, name: other.name, breed: other.breed, photo: other.photo, city: other.city },
      lastMessage: last?.body ?? null,
      lastAt: last?.created_at ?? m.created_at,
    };
  });

  return res.json({ matches });
});

function loadMatchForUser(matchId: number, meId: number) {
  const m = db.prepare("SELECT * FROM matches WHERE id = ?").get(matchId) as
    | { id: number; dog_a: number; dog_b: number }
    | undefined;
  if (!m || (m.dog_a !== meId && m.dog_b !== meId)) return null;
  return m;
}

matchesRouter.get("/:id/messages", requireAuth, (req, res) => {
  const me = myDog(req.user!.id);
  if (!me) return res.status(400).json({ error: "Create your dog profile first" });
  const m = loadMatchForUser(parseInt(req.params.id, 10), me.id);
  if (!m) return res.status(404).json({ error: "Match not found" });

  const other = db.prepare("SELECT * FROM dogs WHERE id = ?").get(otherDogId(m, me.id)) as DogRow;
  const messages = db
    .prepare("SELECT id, sender_id, body, created_at FROM messages WHERE match_id = ? ORDER BY id ASC")
    .all(m.id) as Array<{ id: number; sender_id: number; body: string; created_at: string }>;

  return res.json({
    match: { id: m.id, dog: { id: other.id, name: other.name, breed: other.breed, photo: other.photo } },
    myDogId: me.id,
    messages,
  });
});

matchesRouter.post("/:id/messages", requireAuth, (req, res) => {
  const me = myDog(req.user!.id);
  if (!me) return res.status(400).json({ error: "Create your dog profile first" });
  const m = loadMatchForUser(parseInt(req.params.id, 10), me.id);
  if (!m) return res.status(404).json({ error: "Match not found" });

  const body = String(req.body?.body || "").trim();
  if (!body) return res.status(400).json({ error: "Message cannot be empty" });

  const otherId = otherDogId(m, me.id);
  db.prepare("INSERT INTO messages (match_id, sender_id, body) VALUES (?, ?, ?)").run(m.id, me.id, body);

  // The matched dog (demo) sends a friendly auto-reply so chat feels alive.
  const other = db.prepare("SELECT is_demo FROM dogs WHERE id = ?").get(otherId) as { is_demo: number };
  if (other?.is_demo === 1) {
    const reply = AUTO_REPLIES[Math.floor(Math.random() * AUTO_REPLIES.length)];
    db.prepare("INSERT INTO messages (match_id, sender_id, body) VALUES (?, ?, ?)").run(m.id, otherId, reply);
  }

  const messages = db
    .prepare("SELECT id, sender_id, body, created_at FROM messages WHERE match_id = ? ORDER BY id ASC")
    .all(m.id) as Array<{ id: number; sender_id: number; body: string; created_at: string }>;
  return res.json({ messages });
});
