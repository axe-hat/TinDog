import { Router } from "express";
import { db } from "../db.js";
import { requireAuth } from "../auth.js";
import { dogAvatarSvg } from "../avatar.js";
import type { DogRow } from "../types.js";

export const dogsRouter = Router();

function publicDog(d: DogRow) {
  return {
    id: d.id,
    name: d.name,
    breed: d.breed,
    age: d.age,
    gender: d.gender,
    city: d.city,
    bio: d.bio,
    photo: d.photo,
  };
}

function myDog(userId: number): DogRow | undefined {
  return db.prepare("SELECT * FROM dogs WHERE user_id = ?").get(userId) as DogRow | undefined;
}

// The discover deck: every dog except mine that I haven't swiped yet.
dogsRouter.get("/discover", requireAuth, (req, res) => {
  const me = myDog(req.user!.id);
  if (!me) return res.status(400).json({ error: "Create your dog profile first" });

  const rows = db
    .prepare(
      `SELECT * FROM dogs
       WHERE id != @me
         AND id NOT IN (SELECT target_id FROM swipes WHERE swiper_id = @me)
       ORDER BY RANDOM()
       LIMIT 30`
    )
    .all({ me: me.id }) as DogRow[];

  return res.json({ dogs: rows.map(publicDog) });
});

// Update my dog profile.
dogsRouter.put("/me", requireAuth, (req, res) => {
  const me = myDog(req.user!.id);
  if (!me) return res.status(400).json({ error: "No profile to update" });

  const { name, breed, age, gender, city, bio, regeneratePhoto } = req.body ?? {};
  const newName = name != null ? String(name).trim() : me.name;
  const photo = regeneratePhoto ? dogAvatarSvg(newName + Math.random()) : me.photo;

  db.prepare(
    `UPDATE dogs SET name=?, breed=?, age=?, gender=?, city=?, bio=?, photo=? WHERE id=?`
  ).run(
    newName || me.name,
    breed != null ? String(breed).trim() : me.breed,
    age != null ? Math.max(0, Math.min(30, parseInt(String(age), 10) || me.age)) : me.age,
    gender != null ? String(gender) : me.gender,
    city != null ? String(city).trim() : me.city,
    bio != null ? String(bio).trim() : me.bio,
    photo,
    me.id
  );

  const updated = db.prepare("SELECT * FROM dogs WHERE id = ?").get(me.id) as DogRow;
  return res.json({ dog: publicDog(updated) });
});
