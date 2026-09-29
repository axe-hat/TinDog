import type { MyDog, PublicDog, Gender } from "@tindog/shared";
import { storage } from "../storage/index.js";

export interface DogRow {
  id: number;
  user_id: number | null;
  name: string;
  breed: string;
  age: number;
  gender: Gender;
  city: string;
  bio: string;
  photo_key: string | null;
  avatar_seed: string;
  lat: number | null;
  lng: number | null;
  is_demo: boolean;
  priority: number;
  last_active_at: Date;
  created_at: Date;
}

export const DOG_COLUMNS =
  "d.id, d.user_id, d.name, d.breed, d.age, d.gender, d.city, d.bio, d.photo_key, d.avatar_seed, d.lat, d.lng, d.is_demo, d.priority, d.last_active_at, d.created_at";

export function photoUrl(row: Pick<DogRow, "photo_key" | "avatar_seed">): string {
  return row.photo_key ? storage.publicUrl(row.photo_key) : `/api/avatars/${row.avatar_seed}.svg`;
}

export function toPublicDog(row: DogRow, distanceKm: number | null = null): PublicDog {
  return {
    id: row.id,
    name: row.name,
    breed: row.breed,
    age: row.age,
    gender: row.gender,
    city: row.city,
    bio: row.bio,
    photoUrl: photoUrl(row),
    // Rounded so an exact position can't be triangulated from the API.
    distanceKm: distanceKm == null ? null : Math.max(1, Math.round(distanceKm)),
  };
}

export function toMyDog(row: DogRow): MyDog {
  return {
    ...toPublicDog(row),
    location: row.lat != null && row.lng != null ? { lat: row.lat, lng: row.lng } : null,
  };
}
