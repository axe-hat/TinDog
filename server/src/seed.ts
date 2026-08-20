import "dotenv/config";
import { db, initSchema } from "./db.js";
import { dogAvatarSvg } from "./avatar.js";

interface SeedDog {
  name: string;
  breed: string;
  age: number;
  gender: string;
  city: string;
  bio: string;
}

const DEMO_DOGS: SeedDog[] = [
  { name: "Pebbles", breed: "Corgi", age: 3, gender: "female", city: "New York",
    bio: "Short legs, big dreams. Looking for someone to share my snacks with. 🐾" },
  { name: "Rex", breed: "German Shepherd", age: 4, gender: "male", city: "Chicago",
    bio: "Loyal, protective, and a certified good boy. Fetch is my love language." },
  { name: "Bella", breed: "Golden Retriever", age: 2, gender: "female", city: "Austin",
    bio: "Sunshine in dog form. I like long walks and even longer naps." },
  { name: "Max", breed: "Beagle", age: 5, gender: "male", city: "Seattle",
    bio: "Professional sniffer. Will follow my nose (and you) anywhere." },
  { name: "Luna", breed: "Husky", age: 3, gender: "female", city: "Denver",
    bio: "Talks a lot, runs even more. Swipe right if you can keep up. ❄️" },
  { name: "Charlie", breed: "Labrador", age: 1, gender: "male", city: "Portland",
    bio: "Puppy energy, zero chill. Tennis balls are my whole personality." },
  { name: "Daisy", breed: "Dachshund", age: 4, gender: "female", city: "Miami",
    bio: "Low to the ground, high on life. Looking for a wiener to my schnitzel." },
  { name: "Cooper", breed: "Border Collie", age: 3, gender: "male", city: "Boston",
    bio: "Smartest dog in the park and I know it. Can we herd together?" },
  { name: "Milo", breed: "French Bulldog", age: 2, gender: "male", city: "Los Angeles",
    bio: "Snores like a chainsaw, cuddles like a champ. Non-negotiable: AC." },
  { name: "Ruby", breed: "Poodle", age: 5, gender: "female", city: "San Francisco",
    bio: "Fancy but down to earth. I clean up well and I never shed on the couch." },
  { name: "Zeus", breed: "Great Dane", age: 4, gender: "male", city: "Dallas",
    bio: "Gentle giant. I think I'm a lap dog. Please don't tell me otherwise." },
  { name: "Coco", breed: "Shiba Inu", age: 3, gender: "female", city: "San Diego",
    bio: "Much wow. Very cute. Slightly judgmental. Swipe right for the doge." },
];

export function seedDemoDogs(): void {
  const count = db.prepare("SELECT COUNT(*) AS n FROM dogs WHERE is_demo = 1").get() as { n: number };
  if (count.n > 0) return;

  const insert = db.prepare(
    `INSERT INTO dogs (user_id, name, breed, age, gender, city, bio, photo, is_demo)
     VALUES (NULL, @name, @breed, @age, @gender, @city, @bio, @photo, 1)`
  );
  const tx = db.transaction((dogs: SeedDog[]) => {
    for (const d of dogs) insert.run({ ...d, photo: dogAvatarSvg(d.name + d.breed) });
  });
  tx(DEMO_DOGS);
  console.log(`Seeded ${DEMO_DOGS.length} demo dogs.`);
}

// Allow running directly: `npm run seed`.
if (import.meta.url === `file://${process.argv[1]}`) {
  initSchema();
  seedDemoDogs();
  console.log("Seed complete.");
}
