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
    // Vite 8 bundles with Rolldown: rollupOptions and manualChunks are
    // deprecated in favour of rolldownOptions and codeSplitting groups.
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks cache across deploys; app code changes more often.
        codeSplitting: {
          groups: [
            { name: "react", test: /[\\/]node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ },
            { name: "query", test: /[\\/]node_modules[\\/]@tanstack[\\/]/ },
            { name: "realtime", test: /[\\/]node_modules[\\/](socket\.io[^\\/]*|engine\.io[^\\/]*)[\\/]/ },
            { name: "zod", test: /[\\/]node_modules[\\/]zod[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
