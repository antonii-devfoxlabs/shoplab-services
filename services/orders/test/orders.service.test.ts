// Service tests: the orders service over HTTP and its WebSocket feed,
// with a real cart service beside it. A stand-in answers in place of
// the catalogue, and the events go to a list in memory, not a broker.

import { afterEach, describe, expect, test } from "vitest";
import {
  close,
  error,
  json,
  listen,
  serve,
} from "../../../packages/http/src/http.ts";
import { cartServer } from "../../cart/src/server.ts";
import { memoryPublisher, type Publish } from "../src/events.ts";
import type { OrderPlaced } from "../src/order.ts";
import { ordersServer } from "../src/server.ts";

// Desk Mat, as the real catalogue answers GET /api/v1/products/11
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

const lenasOrder = {
  deliveryMethod: "courier",
  fullName: "Lena Novak",
  phone: "+380 44 123 4567",
  addressLine: "14 Lime Street",
  city: "Kyiv",
  postcode: "01001",
};

type Running = { close(): Promise<void> };
let running: Running[] = [];

afterEach(async () => {
  for (const server of running.reverse()) {
    await server.close();
  }
  running = [];
});

// Starts a catalogue stand-in, a real cart and the orders service.
// Returns the two addresses, the events published and the feed's address.
async function shopWith(publish?: Publish, lostEvents: number[] = []) {
  const catalogue = serve(async (request) =>
    request.url === "/api/v1/products/11"
      ? json(200, deskMat)
      : error(404, "not_found", "No product has this id"),
  );
  const cart = cartServer(await listen(catalogue, 0));
  const cartUrl = await listen(cart, 0);
  const publisher = memoryPublisher();
  const orders = ordersServer({
    cartUrl,
    publish: publish ?? publisher.publish,
    lostEvent: (orderId) => lostEvents.push(orderId),
  });
  const ordersUrl = await listen(orders.server, 0);
  running.push(
    { close: () => close(catalogue) },
    { close: () => close(cart) },
    {
      close: () => {
        orders.feed.close();
        return close(orders.server);
      },
    },
  );
  return {
    cartUrl,
    ordersUrl,
    published: publisher.published,
    feedUrl: `${ordersUrl.replace("http", "ws")}/api/v1/orders/feed`,
  };
}

// A visitor's cart with one Desk Mat; returns the cart's cookie
async function cartWithDeskMat(cartUrl: string): Promise<string> {
  const added = await fetch(`${cartUrl}/api/v1/cart/items`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ productId: 11, quantity: 1 }),
  });
  return added.headers.get("set-cookie") ?? "";
}

function placeOrder(ordersUrl: string, cookie: string, body: unknown) {
  return fetch(`${ordersUrl}/api/v1/orders`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(body),
  });
}

describe("placing an order", { tags: ["SV-14"] }, () => {
  test("an order is saved, published once, and the cart emptied", async () => {
    const shop = await shopWith();
    const cookie = await cartWithDeskMat(shop.cartUrl);

    const response = await placeOrder(shop.ordersUrl, cookie, lenasOrder);

    expect(response.status).toBe(201);
    const { order } = await response.json();
    expect(order).toMatchObject({
      status: "processing",
      totalCents: 2699,
      lines: [{ productName: "Desk Mat", quantity: 1 }],
    });
    expect(shop.published).toEqual([
      expect.objectContaining({ type: "order.placed", orderId: order.id }),
    ]);
    const cart = await fetch(`${shop.cartUrl}/api/v1/cart`, {
      headers: { cookie },
    });
    expect((await cart.json()).cart.lines).toEqual([]);
  });

  test("an empty cart is refused, and nothing is published", async () => {
    const shop = await shopWith();
    const read = await fetch(`${shop.cartUrl}/api/v1/cart`);
    const cookie = read.headers.get("set-cookie") ?? "";

    const response = await placeOrder(shop.ordersUrl, cookie, lenasOrder);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: { code: "empty_cart", message: "Your cart is empty" },
    });
    expect(shop.published).toEqual([]);
  });

  test("a visitor with no cart is refused", async () => {
    const shop = await shopWith();

    const response = await placeOrder(shop.ordersUrl, "", lenasOrder);

    expect(response.status).toBe(409);
  });

  test("an unknown delivery method is refused", async () => {
    const shop = await shopWith();
    const cookie = await cartWithDeskMat(shop.cartUrl);

    const response = await placeOrder(shop.ordersUrl, cookie, {
      ...lenasOrder,
      deliveryMethod: "drone",
    });

    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe(
      "invalid_delivery_method",
    );
  });

  test("a broker that is down does not undo the order", async () => {
    const lostEvents: number[] = [];
    const shop = await shopWith(async () => {
      throw new Error("the broker is down");
    }, lostEvents);
    const cookie = await cartWithDeskMat(shop.cartUrl);

    const response = await placeOrder(shop.ordersUrl, cookie, lenasOrder);

    expect(response.status).toBe(201);
    const { order } = await response.json();
    expect(lostEvents).toEqual([order.id]);
  });

  test("any other address is not found", async () => {
    const shop = await shopWith();

    const response = await fetch(`${shop.ordersUrl}/api/v1/orders/1`);

    expect(response.status).toBe(404);
  });

  test("the service says it is healthy", async () => {
    const shop = await shopWith();

    const response = await fetch(`${shop.ordersUrl}/health`);

    expect(await response.json()).toEqual({ status: "ok" });
  });
});

describe("the order feed", { tags: ["SV-14"] }, () => {
  test("an open connection gets the order's event", async () => {
    const shop = await shopWith();
    const cookie = await cartWithDeskMat(shop.cartUrl);
    // Node's own WebSocket client; the connection opens before the
    // order, since the feed sends nothing again
    const socket = new WebSocket(shop.feedUrl);
    await new Promise((opened) => socket.addEventListener("open", opened));
    const received = new Promise<OrderPlaced>((resolve) =>
      socket.addEventListener("message", (message) =>
        resolve(JSON.parse(String(message.data))),
      ),
    );

    const response = await placeOrder(shop.ordersUrl, cookie, lenasOrder);
    const { order } = await response.json();

    expect(await received).toMatchObject({
      type: "order.placed",
      orderId: order.id,
      fullName: "Lena Novak",
    });
    socket.close();
  });
});
