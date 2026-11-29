import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [sveltekit()],
  optimizeDeps: {
    exclude: ["@tushar.panja15/habitloop-component"],
  },
  test: {
    environment: "jsdom",
    globals: true,
    include: ["src/**/*.spec.ts", "tests/unit/**/*.test.ts"],
    testTimeout: 20000,
  },
});
