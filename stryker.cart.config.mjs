// Mutation testing for the cart's stores: `npx stryker run
// stryker.cart.config.mjs`. The same settings as stryker.config.mjs,
// for other files.

/** @type {import("@stryker-mutator/api/core").PartialStrykerOptions} */
export default {
  testRunner: "vitest",
  // The two stores that keep the cart's carts: in memory and in Postgres
  mutate: [
    "services/cart/src/cart-store.ts",
    "services/cart/src/postgres-cart-store.ts",
  ],
  // Run only the tests in the cart's folder; the database tests need
  // Docker
  vitest: { dir: "services/cart" },
  // Stryker 10.1 reads tsconfig.json with TypeScript's own code, which
  // TypeScript 7 no longer has. The tests do not need the file.
  ignorePatterns: ["tsconfig.json"],
  coverageAnalysis: "perTest",
  // A database test starts Postgres for each run: give it time
  timeoutMS: 60_000,
  reporters: ["clear-text", "progress", "html"],
  htmlReporter: { fileName: "reports/mutation/cart.html" },
};
