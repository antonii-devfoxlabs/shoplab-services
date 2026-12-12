// Integration tests of the whole shop API: the gateway, the catalogue,
// the cart and the orders, all started for the run, called at one
// address as the Level 1 suite calls ShopLab

import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { close, listen, serve } from "../../../packages/http/src/http.ts";
import { cartServer } from "../../cart/src/server.ts";
import { catalogueServer } from "../../catalogue/src/server.ts";
import { memoryPublisher } from "../../orders/src/events.ts";
import { ordersServer } from "../../orders/src/server.ts";
import { gatewayServer } from "../src/server.ts";

// The test door is open, as in docker compose (SV-11)
const catalogue = catalogueServer({ testHooks: true });
let cart: ReturnType<typeof cartServer>;
let orders: ReturnType<typeof ordersServer>;
const events = memoryPublisher();
let gateway: ReturnType<typeof gatewayServer>;
let shopUrl = "";

beforeAll(async () => {
  const catalogueUrl = await listen(catalogue, 0);
  cart = cartServer(catalogueUrl);
  const cartUrl = await listen(cart, 0);
  orders = ordersServer({ cartUrl, publish: events.publish });
  const ordersUrl = await listen(orders.server, 0);
  gateway = gatewayServer({ catalogueUrl, cartUrl, ordersUrl });
  shopUrl = await listen(gateway, 0);
});

afterAll(async () => {
  await close(gateway);
  orders.feed.close();
  await close(orders.server);
  await close(cart);
  await close(catalogue);
});

describe("the shop API through the gateway", () => {
  test(
    "the products and the cart answer at one address",
    { tags: ["SL-3", "SL-4"] },
    async () => {
      const product = await fetch(`${shopUrl}/api/v1/products/11`);
      expect((await product.json()).name).toBe("Desk Mat");

      const added = await fetch(`${shopUrl}/api/v1/cart/items`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productId: 11, quantity: 1 }),
      });
      expect(added.status).toBe(201);
      expect(added.headers.get("set-cookie")).toContain("shoplab_cart=");
    },
  );

  // Every test in this file shares one cart service, so this one reads
  // the shop's settings and changes nothing
  test(
    "the catalogue's GraphQL door answers at the same address",
    { tags: ["SV-12"] },
    async () => {
      const response = await fetch(`${shopUrl}/graphql`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: '{ product(id: "11") { name } }' }),
      });

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        data: { product: { name: "Desk Mat" } },
      });
    },
  );

  test(
    "the shop's settings answer at the same address",
    { tags: ["SV-9"] },
    async () => {
      const response = await fetch(`${shopUrl}/api/v1/settings`);

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        settings: { freeDeliveryFromCents: 5000, quoteDownload: true },
      });
    },
  );

  test(
    "a quote email's job is found at the address the answer gives",
    { tags: ["SV-10"] },
    async () => {
      const added = await fetch(`${shopUrl}/api/v1/cart/items`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productId: 11, quantity: 1 }),
      });
      const cookie = (added.headers.get("set-cookie") ?? "").split(";")[0];

      const answer = await fetch(`${shopUrl}/api/v1/cart/quote-emails`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({ email: "kofi@example.com" }),
      });
      const job = await fetch(
        `${shopUrl}${answer.headers.get("location") ?? "/no-location"}`,
      );

      expect(answer.status).toBe(202);
      expect(job.status).toBe(200);
      expect((await job.json()).job.email).toBe("kofi@example.com");
    },
  );

  test(
    "a product made through the test door is in the catalogue",
    { tags: ["SV-11"] },
    async () => {
      const made = await fetch(`${shopUrl}/api/v1/test/products`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Garden Kit 2b9c",
          category: "garden",
          price: 7,
        }),
      });
      const { id } = await made.json();
      const product = await fetch(`${shopUrl}/api/v1/products/${id}`);

      expect(made.status).toBe(201);
      expect((await product.json()).name).toBe("Garden Kit 2b9c");
    },
  );

  test(
    "an order is placed from the cart at the same address",
    { tags: ["SV-14"] },
    async () => {
      const added = await fetch(`${shopUrl}/api/v1/cart/items`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productId: 11, quantity: 1 }),
      });
      const cookie = added.headers.get("set-cookie") ?? "";

      const placed = await fetch(`${shopUrl}/api/v1/orders`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({ deliveryMethod: "pickup", fullName: "Omar" }),
      });

      expect(placed.status).toBe(201);
      const { order } = await placed.json();
      expect(events.published).toContainEqual(
        expect.objectContaining({ orderId: order.id }),
      );
    },
  );

  test("a path no service owns is a 404", { tags: ["SV-2"] }, async () => {
    const response = await fetch(`${shopUrl}/api/v1/wishlist`);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: {
        code: "not_found",
        message: "There is nothing at this address",
      },
    });
  });
});

describe("a service that does not answer", () => {
  test(
    "the gateway gives up after its time limit",
    { tags: ["SV-1"] },
    async () => {
      // A stand-in catalogue: it takes the request and never answers
      const silentCatalogue = serve(() => new Promise(() => {}));
      const catalogueUrl = await listen(silentCatalogue, 0);
      // A time limit of 200 ms, so the test does not wait 10 seconds
      const gatewayAlone = gatewayServer(
        { catalogueUrl, cartUrl: catalogueUrl },
        200,
      );
      const gatewayUrl = await listen(gatewayAlone, 0);

      const response = await fetch(`${gatewayUrl}/api/v1/products/11`);

      expect(response.status).toBe(504);
      expect(await response.json()).toEqual({
        error: {
          code: "service_timeout",
          message: "A service of the shop took too long to answer",
        },
      });
      silentCatalogue.closeAllConnections();
      await close(silentCatalogue);
      await close(gatewayAlone);
    },
  );
});
