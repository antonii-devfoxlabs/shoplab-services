import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// The tests by level. `npx vitest run --project unit` runs one level.
export default defineConfig({
  test: {
    // The requirement each test checks: a story of ShopLab's
    // /docs/requirements, or one of docs/requirements.md here. A test
    // names it in `tags`; a name not listed below fails the run.
    tags: [
      { name: "SL-3", description: "Browse the catalogue" },
      { name: "SL-4", description: "Cart" },
      { name: "SL-5", description: "Promo codes" },
      { name: "SL-6", description: "Delivery prices" },
      { name: "SL-7", description: "Checkout" },
      { name: "SV-1", description: "A service that is too slow" },
      { name: "SV-2", description: "An address no service owns" },
      { name: "SV-3", description: "A service that is down" },
      { name: "SV-4", description: "An address the courier does not serve" },
      { name: "SV-5", description: "A courier that does not answer" },
      { name: "SV-6", description: "Sign in with a code sent by email" },
      { name: "SV-7", description: "Fill the cart from a shopping list" },
      { name: "SV-8", description: "Download a quote for the cart" },
      { name: "SV-9", description: "The shop's settings, and a cart's own" },
      { name: "SV-10", description: "Email the quote, in a background job" },
      {
        name: "SV-11",
        description: "A test door, in test environments only",
      },
      { name: "SV-12", description: "The catalogue in GraphQL" },
      { name: "SV-13", description: "The catalogue over gRPC" },
      {
        name: "SV-14",
        description: "Orders, and the event the shop publishes for each",
      },
      {
        name: "SV-15",
        description: "A reader for test suites, which changes nothing",
      },
    ],
    // `npx vitest run --coverage` counts which code the tests ran
    coverage: {
      provider: "v8",
      // Every source file, so a file no test loads counts as 0%. Code
      // only: a schema file (.graphql, .proto) is not JavaScript
      include: ["packages/*/src/**/*.{ts,tsx}", "services/*/src/**/*.ts"],
      // main.ts only starts a service: the containers job runs it
      exclude: ["**/*.test.ts", "**/*.test.tsx", "services/*/src/main.ts"],
      // A floor at today's numbers: the run fails if any falls below.
      // Raise it when they rise; never lower it to pass a run.
      thresholds: { statements: 85, branches: 73, functions: 94, lines: 85 },
    },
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
        // One service against a real message broker, a RabbitMQ started
        // in a container for the run: needs Docker
        test: {
          name: "broker",
          include: ["services/*/test/**/*.broker.test.ts"],
        },
      },
      {
        // One service against a virtual service of a third party, started
        // in a container for the run: needs Docker
        test: {
          name: "virtual",
          include: ["services/*/test/**/*.virtual.test.ts"],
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
