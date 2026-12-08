// The cart's side of its contract with the catalogue. Pact answers in
// place of the catalogue, from what this test says the cart needs, and
// writes those needs to pacts/cart-catalogue.json. The catalogue
// checks that file against itself in its own contract test.

import path from "node:path";
import { MatchersV3, PactV4 } from "@pact-foundation/pact";
import { describe, expect, test } from "vitest";
import { fetchProduct } from "../src/catalogue-client.ts";

const { like } = MatchersV3;

const pact = new PactV4({
  consumer: "cart",
  provider: "catalogue",
  dir: path.resolve(import.meta.dirname, "../../../pacts"),
  logLevel: "warn",
});

describe(
  "the cart, as a consumer of the catalogue",
  { tags: ["SL-4"] },
  () => {
    test("reads a product's name, picture, price and stock", async () => {
      await pact
        .addInteraction()
        .given("Desk Mat is in the catalogue")
        .uponReceiving("a request for one product")
        .withRequest("GET", "/api/v1/products/11")
        .willRespondWith(200, (response) => {
          // Only the fields the cart reads. like() asks for the same
          // type, not the same value.
          response.jsonBody(
            like({
              id: 11,
              slug: "desk-mat",
              name: "Desk Mat",
              price: 22,
              inStock: true,
              imageUrl: "/images/products/desk-mat.svg",
            }),
          );
        })
        .executeTest(async (catalogue) => {
          const lookup = await fetchProduct(catalogue.url, 11);

          expect(lookup).toEqual({
            found: true,
            inStock: true,
            product: {
              id: 11,
              slug: "desk-mat",
              name: "Desk Mat",
              imageUrl: "/images/products/desk-mat.svg",
              unitPriceCents: 2200,
            },
          });
        });
    });
  },
);
