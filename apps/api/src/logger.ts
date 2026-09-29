import { pino } from "pino";
import { config } from "./config.js";

export const logger = pino({
  level: config.isTest ? "silent" : config.LOG_LEVEL,
  base: { service: "tindog" },
  redact: ["req.headers.authorization", "req.headers.cookie", "*.password", "*.accessToken"],
  transport: config.isProd || config.isTest ? undefined : { target: "pino-pretty", options: { colorize: true } },
});
