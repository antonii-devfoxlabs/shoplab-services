import { defineConfig } from "vitest/config";

// The tests by level. `npx vitest run --project unit` runs one level.
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: [
            "packages/*/src/**/*.test.ts",
            "services/*/src/**/*.test.ts",
          ],
        },
      },
      {
        test: {
          name: "service",
          include: ["services/*/test/**/*.service.test.ts"],
        },
      },
      {
        test: {
          name: "integration",
          include: ["services/*/test/**/*.integration.test.ts"],
        },
      },
    ],
  },
});
