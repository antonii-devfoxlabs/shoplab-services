// Integration tests: the cart service and a real catalogue service,
// both started for the run, talking to each other over HTTP

import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { close, listen } from "../../../packages/http/src/http.ts";
import { catalogueServer } from "../../catalogue/src/server.ts";
import { cartServer } from "../src/server.ts";

const catalogue = catalogueServer();
let cart: ReturnType<typeof cartServer>;
let cartUrl = "";

beforeAll(async () => {
  const catalogueUrl = await listen(catalogue, 0);
  cart = cartServer(catalogueUrl);
  cartUrl = await listen(cart, 0);
});

afterAll(async () => {
  await close(cart);
  await close(catalogue);
});

// A visitor: every request sends the cart cookie the first answer set
function visitor() {
  let cookie = "";
  return async (path: string, method = "GET", body?: unknown) => {
    const response = await fetch(`${cartUrl}${path}`, {
      method,
      headers: { "content-type": "application/json", cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookie = response.headers.get("set-cookie");
    if (setCookie !== null) {
      cookie = setCookie.split(";")[0];
    }
    return response;
  };
}

describe("the cart with the catalogue", () => {
  // Desk Mat's name and price from the catalogue: checked without the
  // catalogue running, by the cart's service tests (euros become cents)
  // and by the contract between the cart and the catalogue

  // A product out of stock is refused: checked by the cart's service
  // tests with a stub catalogue, so that it does not depend on what the
  // real catalogue has in stock

  test(
    "the cart is kept between requests by its cookie",
    { tags: ["SL-4"] },
    async () => {
      const send = visitor();
      await send("/api/v1/cart/items", "POST", {
        productId: 10,
        quantity: 2,
      });
      const response = await send("/api/v1/cart");
      const body = await response.json();
      expect(body.cart.itemCount).toBe(2);
    },
  );

  test(
    "WELCOME10 takes 10% off the goods in the cart",
    { tags: ["SL-5"] },
    async () => {
      const send = visitor();
      await send("/api/v1/cart/items", "POST", {
        productId: 13,
        quantity: 1,
      });
      const response = await send("/api/v1/cart/promo", "POST", {
        code: "WELCOME10",
      });
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.cart.price.discountCents).toBe(500);
    },
  );
});
