import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts", "src/infrastructure/worker/worker.ts"],
  format: ["esm"],
  outDir: "dist",
  clean: true,
  sourcemap: true,
  skipNodeModulesBundle: true,
  target: "node20",
  dts: true,
});
