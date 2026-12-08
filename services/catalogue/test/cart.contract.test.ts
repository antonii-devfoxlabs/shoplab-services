// The catalogue's side of its contract with the cart: replays every
// request in the cart's pact against the real catalogue, and checks
// each answer against what the cart said it needs. No cart runs here.

import path from "node:path";
import { Verifier } from "@pact-foundation/pact";
import { afterAll, beforeAll, describe, test } from "vitest";
import { close, listen } from "../../../packages/http/src/http.ts";
import { catalogueServer } from "../src/server.ts";

const server = catalogueServer();
let catalogueUrl = "";

beforeAll(async () => {
  catalogueUrl = await listen(server, 0);
});

afterAll(async () => {
  await close(server);
});

describe("the catalogue, as the cart's provider", { tags: ["SL-4"] }, () => {
  test("answers every request in the cart's pact", async () => {
    await new Verifier({
      provider: "catalogue",
      providerBaseUrl: catalogueUrl,
      logLevel: "warn",
      pactUrls: [
        path.resolve(
          import.meta.dirname,
          "../../../pacts/cart-catalogue.json",
        ),
      ],
      stateHandlers: {
        // The catalogue's products are fixed, so Desk Mat is always there
        "Desk Mat is in the catalogue": async () => {},
      },
    }).verifyProvider();
  }, 30_000);
});
