import { playwright } from "@vitest/browser-playwright";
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
        // One part of a page, drawn alone in a real browser
        test: {
          name: "component",
          include: ["packages/ui/src/**/*.test.tsx"],
          browser: {
            enabled: true,
            provider: playwright(),
            headless: true,
            instances: [{ browser: "chromium" }],
          },
        },
      },
      {
        test: {
          name: "service",
          include: ["services/*/test/**/*.service.test.ts"],
        },
      },
      {
        // One service's code against its real database, a Postgres
        // started in a container for the run: needs Docker
        test: {
          name: "database",
          include: ["services/*/test/**/*.database.test.ts"],
        },
      },
      {
        // Each side of a contract between two services, alone: the
        // cart against Pact's stand-in, the catalogue against the pact
        test: {
          name: "contract",
          include: ["services/*/test/**/*.contract.test.ts"],
          // One file at a time: the cart's test writes the pact file
          // that the catalogue's test reads
          fileParallelism: false,
          // Pact sends usage statistics unless this is set
          env: { PACT_DO_NOT_TRACK: "true" },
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
