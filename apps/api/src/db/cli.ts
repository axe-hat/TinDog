import { migrate } from "./migrate.js";
import { seedDemoDogs } from "./seed.js";
import { pool } from "./pool.js";

// Usage: tsx src/db/cli.ts migrate | seed
const command = process.argv[2];

try {
  if (command === "migrate") {
    const ran = await migrate();
    console.log(ran.length ? `Applied: ${ran.join(", ")}` : "Database is up to date.");
  } else if (command === "seed") {
    await migrate();
    const n = await seedDemoDogs();
    console.log(n ? `Seeded ${n} demo dogs.` : "Demo dogs already present.");
  } else {
    console.error("Usage: db:cli <migrate|seed>");
    process.exitCode = 1;
  }
} finally {
  await pool.end();
}
