// Runs before every test file (and before the app's config is imported).
// CI provides TEST_DATABASE_URL / TEST_REDIS_URL; the defaults match docker compose.
process.env.NODE_ENV = "test";
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://tindog:tindog@localhost:5432/tindog_test";
process.env.REDIS_URL = process.env.TEST_REDIS_URL ?? "redis://localhost:6379/1";
process.env.DEMO_REPLY_DELAY_MS = "0";
process.env.SEED_DEMO_DOGS = "false";
process.env.STORAGE_DRIVER = "local";
process.env.LOCAL_UPLOAD_DIR = "./.test-uploads";
// Tests create many accounts from one IP.
process.env.SIGNUP_LIMIT_PER_HOUR = "10000";
