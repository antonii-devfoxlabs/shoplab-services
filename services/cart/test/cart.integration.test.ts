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
  test("adding Desk Mat takes its name and price from the catalogue", async () => {
    const send = visitor();
    const response = await send("/api/v1/cart/items", "POST", {
      productId: 11,
      quantity: 1,
    });
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.cart.lines).toMatchObject([
      { productId: 11, productName: "Desk Mat", unitPriceCents: 2200 },
    ]);
    expect(body.cart.price).toEqual({
      subtotalCents: 2200,
      discountCents: 0,
      deliveryCents: 499,
      totalCents: 2699,
    });
  });

  test("a product out of stock is refused", async () => {
    const send = visitor();
    const response = await send("/api/v1/cart/items", "POST", {
      productId: 21,
      quantity: 1,
    });
    expect(response.status).toBe(409);
    const body = await response.json();
    expect(body.error.code).toBe("out_of_stock");
  });

  test("the cart is kept between requests by its cookie", async () => {
    const send = visitor();
    await send("/api/v1/cart/items", "POST", { productId: 10, quantity: 2 });
    const response = await send("/api/v1/cart");
    const body = await response.json();
    expect(body.cart.itemCount).toBe(2);
  });

  test("WELCOME10 takes 10% off the goods in the cart", async () => {
    const send = visitor();
    await send("/api/v1/cart/items", "POST", { productId: 13, quantity: 1 });
    const response = await send("/api/v1/cart/promo", "POST", {
      code: "WELCOME10",
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.cart.price.discountCents).toBe(500);
  });
});
