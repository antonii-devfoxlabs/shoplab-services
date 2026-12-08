// Mutation testing with StrykerJS: `npx stryker run` makes small changes
// (mutants) in the code below, one at a time, and runs the tests against
// each. A mutant no test notices shows a line the tests do not check.

/** @type {import("@stryker-mutator/api/core").PartialStrykerOptions} */
export default {
  testRunner: "vitest",
  // One service at a time: here, the gateway
  mutate: ["services/gateway/src/server.ts"],
  // Run only the tests in the gateway's folder
  vitest: { dir: "services/gateway" },
  // Stryker 10.1 reads tsconfig.json with TypeScript's own code, which
  // TypeScript 7 no longer has. The tests do not need the file.
  ignorePatterns: ["tsconfig.json"],
  coverageAnalysis: "perTest",
  // The result in the terminal, and as a web page in reports/mutation
  reporters: ["clear-text", "progress", "html"],
};
