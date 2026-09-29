import { defineConfig } from "tsup";

// Bundle the two entrypoints. @tindog/shared ships TypeScript source, so it is
// inlined; every other dependency stays external and is installed at runtime.
export default defineConfig({
  entry: ["src/server.ts", "src/worker.ts", "src/db/cli.ts"],
  format: "esm",
  platform: "node",
  target: "node20",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  noExternal: ["@tindog/shared"],
});
