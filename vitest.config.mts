import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "tests/**/*.test.{ts,tsx}"],
    exclude: [...configDefaults.exclude, "tests/e2e/**", "tests/visual/**", ".next/**", "pipeline/**"],
    // The machine is shared with Blender and a browser, so stay small.
    maxWorkers: 2,
    testTimeout: 15_000,
  },
});
