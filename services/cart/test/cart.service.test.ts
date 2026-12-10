// Service tests: the cart service alone, called over HTTP. A stand-in
// answers in place of the catalogue service, so each test decides what
// the catalogue says.

import { afterEach, describe, expect, test, vi } from "vitest";
import {
  close,
  error,
  json,
  listen,
  serve,
  type Reply,
} from "../../../packages/http/src/http.ts";
import { cartServer } from "../src/server.ts";

// A stand-in for the catalogue gets the path the cart asks for, such
// as /api/v1/products/11, and gives back the answer
type CatalogueStandIn = (path: string) => Reply;

// Two products as the real catalogue answers them, copied from
// GET /api/v1/products/11 and GET /api/v1/products/21
const deskMat = {
  id: 11,
  slug: "desk-mat",
  name: "Desk Mat",
  description: "Felt, 80 by 40 cm. Quietens a keyboard.",
  category: "desk",
  price: 22,
  currency: "EUR",
  inStock: true,
  imageUrl: "/images/products/desk-mat.svg",
};
const seedBox = {
  id: 21,
  slug: "seed-box",
  name: "Seed Box",
  description: "A tin with dividers for seed packets.",
  category: "garden",
  price: 18.5,
  currency: "EUR",
  inStock: false,
  imageUrl: "/images/products/seed-box.svg",
};

// A fake catalogue: it finds a product by its id among the products it
// is given, as the real catalogue does among its 37, and answers 404
// for any other id
function fakeCatalogue(products: (typeof deskMat)[]): CatalogueStandIn {
  return (path) => {
    const product = products.find(
      (known) => path === `/api/v1/products/${known.id}`,
    );
    if (product === undefined) {
      return error(404, "not_found", "No product has this id");
    }
    return json(200, product);
  };
}

let running: ReturnType<typeof serve>[] = [];

afterEach(async () => {
  for (const server of running) {
    await close(server);
  }
  running = [];
});

// Starts the cart with a stand-in in place of the catalogue. Returns a
// function that adds one of a product to a new visitor's cart.
async function cartWith(catalogue: CatalogueStandIn) {
  const standIn = serve(async (request) => catalogue(request.url ?? "/"));
  const cart = cartServer(await listen(standIn, 0));
  const cartUrl = await listen(cart, 0);
  running.push(cart, standIn);
  return (productId: number) =>
    fetch(`${cartUrl}/api/v1/cart/items`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ productId, quantity: 1 }),
    });
}

describe("the cart service", () => {
  test("a product out of stock is refused", { tags: ["SL-3"] }, async () => {
    // A stub: the same answer, whatever the cart asks
    const addToCart = await cartWith(() => json(200, seedBox));

    const response = await addToCart(21);

    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("out_of_stock");
  });

  test(
    "a price in euros becomes a line in cents",
    { tags: ["SL-4"] },
    async () => {
      const addToCart = await cartWith(fakeCatalogue([deskMat, seedBox]));

      const response = await addToCart(11);

      expect(response.status).toBe(201);
      const body = await response.json();
      expect(body.cart.lines[0].unitPriceCents).toBe(2200);
    },
  );
});

// SPRING25 works through 31 May 2025, a day in UTC (SL-5). The cart asks
// the clock for today's date, so these tests set the clock: the cart
// then lives on the day each test chooses, whatever today is.
describe("a promo code's last day", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  // Starts a new cart, and applies a promo code as a new visitor. A
  // promo code needs nothing from the catalogue: any stand-in will do.
  async function applyPromoCode(code: string) {
    const standIn = serve(async () => json(200, {}));
    const cart = cartServer(await listen(standIn, 0));
    const cartUrl = await listen(cart, 0);
    running.push(cart, standIn);
    return fetch(`${cartUrl}/api/v1/cart/promo`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
    });
  }

  test(
    "SPRING25 works to the last second of 31 May, in UTC",
    { tags: ["SL-5"] },
    async () => {
      vi.setSystemTime(new Date("2025-05-31T23:59:59Z"));

      const response = await applyPromoCode("SPRING25");

      expect(response.status).toBe(200);
    },
  );

  test(
    "SPRING25 is refused from 1 June, in UTC",
    { tags: ["SL-5"] },
    async () => {
      vi.setSystemTime(new Date("2025-06-01T00:00:00Z"));

      const response = await applyPromoCode("SPRING25");

      expect(response.status).toBe(400);
      expect((await response.json()).error.message).toBe(
        "This promo code has expired",
      );
    },
  );
});
