import { defineConfig } from "vite";

export default defineConfig({
  // Static files copied as-is into the build. Not "public/": that folder only
  // holds an old, gitignored font pack that must never be deployed.
  publicDir: "static",
  build: {
    outDir: "dist",
    target: "es2022",
  },
});
