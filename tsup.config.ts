import { defineConfig } from "tsup";
export default defineConfig({
  entry: ["src/cli.ts", "src/index.ts"],
  format: ["esm"],
  target: "node18",
  clean: true,
  dts: { entry: "src/index.ts" },
  banner: { js: "#!/usr/bin/env node" },
  splitting: false,
  shims: false,
});
