import { pool } from "./pool.js";
import { logger } from "../logger.js";

// Twelve demo dogs, placed in real cities so the radius filter has something
// to work with. They like everyone back and reply to messages (via the worker)
// so a fresh install feels alive.

const DEMO_DOGS = [
  { name: "Pebbles", breed: "Corgi", age: 3, gender: "female", city: "New York", lat: 40.7128, lng: -74.006,
    bio: "Short legs, big dreams. Looking for someone to share my snacks with. 🐾" },
  { name: "Rex", breed: "German Shepherd", age: 4, gender: "male", city: "Chicago", lat: 41.8781, lng: -87.6298,
    bio: "Loyal, protective, and a certified good boy. Fetch is my love language." },
  { name: "Bella", breed: "Golden Retriever", age: 2, gender: "female", city: "Austin", lat: 30.2672, lng: -97.7431,
    bio: "Sunshine in dog form. I like long walks and even longer naps." },
  { name: "Max", breed: "Beagle", age: 5, gender: "male", city: "Seattle", lat: 47.6062, lng: -122.3321,
    bio: "Professional sniffer. Will follow my nose (and you) anywhere." },
  { name: "Luna", breed: "Husky", age: 3, gender: "female", city: "Denver", lat: 39.7392, lng: -104.9903,
    bio: "Talks a lot, runs even more. Swipe right if you can keep up. ❄️" },
  { name: "Charlie", breed: "Labrador", age: 1, gender: "male", city: "Portland", lat: 45.5152, lng: -122.6784,
    bio: "Puppy energy, zero chill. Tennis balls are my whole personality." },
  { name: "Daisy", breed: "Dachshund", age: 4, gender: "female", city: "Miami", lat: 25.7617, lng: -80.1918,
    bio: "Low to the ground, high on life. Looking for a wiener to my schnitzel." },
  { name: "Cooper", breed: "Border Collie", age: 3, gender: "male", city: "Boston", lat: 42.3601, lng: -71.0589,
    bio: "Smartest dog in the park and I know it. Can we herd together?" },
  { name: "Milo", breed: "French Bulldog", age: 2, gender: "male", city: "Los Angeles", lat: 34.0522, lng: -118.2437,
    bio: "Snores like a chainsaw, cuddles like a champ. Non-negotiable: AC." },
  { name: "Ruby", breed: "Poodle", age: 5, gender: "female", city: "San Francisco", lat: 37.7749, lng: -122.4194,
    bio: "Fancy but down to earth. I clean up well and I never shed on the couch." },
  { name: "Zeus", breed: "Great Dane", age: 4, gender: "male", city: "Dallas", lat: 32.7767, lng: -96.797,
    bio: "Gentle giant. I think I'm a lap dog. Please don't tell me otherwise." },
  { name: "Coco", breed: "Shiba Inu", age: 3, gender: "female", city: "San Diego", lat: 32.7157, lng: -117.1611,
    bio: "Much wow. Very cute. Slightly judgmental. Swipe right for the doge." },
] as const;

export async function seedDemoDogs(): Promise<number> {
  const { rows } = await pool.query<{ n: number }>("SELECT count(*) AS n FROM dogs WHERE is_demo");
  if ((rows[0]?.n ?? 0) > 0) return 0;
  // One multi-row insert; the avatar seed is derived from name+breed so demo avatars are stable.
  const values: unknown[] = [];
  const tuples = DEMO_DOGS.map((d, i) => {
    values.push(d.name, d.breed, d.age, d.gender, d.city, d.bio, d.lat, d.lng, `${d.name}${d.breed}`.replace(/[^A-Za-z0-9]/g, ""));
    const o = i * 9;
    return `($${o + 1}, $${o + 2}, $${o + 3}, $${o + 4}, $${o + 5}, $${o + 6}, $${o + 7}, $${o + 8}, $${o + 9}, true)`;
  });
  await pool.query(
    `INSERT INTO dogs (name, breed, age, gender, city, bio, lat, lng, avatar_seed, is_demo) VALUES ${tuples.join(", ")}`,
    values,
  );
  logger.info({ count: DEMO_DOGS.length }, "seeded demo dogs");
  return DEMO_DOGS.length;
}
