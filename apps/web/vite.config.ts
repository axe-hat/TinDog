/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In dev the browser talks only to Vite; /api, /socket.io and /uploads are
// proxied to the API, so cookies stay first-party and no CORS is involved.
const target = process.env.VITE_API_TARGET ?? "http://localhost:4300";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": { target, changeOrigin: true },
      "/uploads": { target, changeOrigin: true },
      "/socket.io": { target, ws: true, changeOrigin: true },
    },
  },
  build: {
    sourcemap: true,
    rollupOptions: {
      output: {
        // Long-lived vendor chunks cache across deploys; app code changes more often.
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (/[\\/](react|react-dom|react-router|scheduler)[\\/]/.test(id)) return "react";
          if (id.includes("@tanstack")) return "query";
          if (/socket\.io|engine\.io/.test(id)) return "realtime";
          if (/[\\/]zod[\\/]/.test(id)) return "zod";
          return undefined;
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
