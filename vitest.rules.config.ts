import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/firebase/rules.test.ts"],
    testTimeout: 20000,
    hookTimeout: 30000,
  },
});
