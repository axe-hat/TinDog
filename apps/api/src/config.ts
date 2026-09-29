import { z } from "zod";

// Load apps/api/.env for local development. Production gets real env vars.
if (process.env.NODE_ENV !== "production") {
  try {
    process.loadEnvFile();
  } catch {
    // no .env file - defaults below apply
  }
}

const bool = z
  .enum(["true", "false", "1", "0"])
  .transform((v) => v === "true" || v === "1");

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(4300),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
    CORS_ORIGINS: z.string().default("http://localhost:5173"),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),

    DATABASE_URL: z.string().url().default("postgres://tindog:tindog@localhost:5432/tindog"),
    DATABASE_POOL_MAX: z.coerce.number().int().positive().default(10),
    REDIS_URL: z.string().url().default("redis://localhost:6379"),

    JWT_ACCESS_SECRET: z.string().min(32).default("change-me-dev-access-secret-at-least-32-chars"),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
    SIGNUP_LIMIT_PER_HOUR: z.coerce.number().int().positive().default(20),

    STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
    LOCAL_UPLOAD_DIR: z.string().default("./uploads"),
    S3_ENDPOINT: z.string().url().optional(),
    S3_REGION: z.string().default("us-east-1"),
    S3_BUCKET: z.string().default("tindog-photos"),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    S3_FORCE_PATH_STYLE: bool.default(true),
    S3_PUBLIC_URL: z.string().url().optional(),

    SEED_DEMO_DOGS: bool.default(true),
    DEMO_REPLY_DELAY_MS: z.coerce.number().int().min(0).default(1500),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === "production" && env.JWT_ACCESS_SECRET.startsWith("change-me")) {
      ctx.addIssue({ code: "custom", path: ["JWT_ACCESS_SECRET"], message: "must be set to a real secret in production" });
    }
    if (env.STORAGE_DRIVER === "s3" && !env.S3_PUBLIC_URL) {
      ctx.addIssue({ code: "custom", path: ["S3_PUBLIC_URL"], message: "is required when STORAGE_DRIVER=s3" });
    }
  });

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment configuration:\n" + z.prettifyError(parsed.error));
  process.exit(1);
}

export const config = {
  ...parsed.data,
  isProd: parsed.data.NODE_ENV === "production",
  isTest: parsed.data.NODE_ENV === "test",
  corsOrigins: parsed.data.CORS_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean),
};

export type Config = typeof config;
