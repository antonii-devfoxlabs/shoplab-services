// The orders service (SV-14): places a visitor's order from the cart,
// keeps it in an OrderStore, and tells the rest of the shop. It publishes
// an order.placed event to the broker, for the other services, and sends
// the same event to every page that has the order feed open.

import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import {
  error,
  json,
  readJson,
  serve,
} from "../../../packages/http/src/http.ts";
import { emptyCart, readCart } from "./cart-client.ts";
import { memoryPublisher, type Publish } from "./events.ts";
import { orderFeed, type OrderFeed } from "./feed.ts";
import {
  newOrder,
  orderBody,
  orderPlaced,
  readOrderDetails,
} from "./order.ts";
import { memoryOrderStore, type OrderStore } from "./order-store.ts";

export type OrdersSetup = {
  cartUrl: string;
  store?: OrderStore;
  publish?: Publish;
  // The moment an order is placed; a test may fix it
  now?: () => Date;
  // Told about an order whose event could not be published
  lostEvent?: (orderId: number, problem: unknown) => void;
};

const emptyCartReply = error(409, "empty_cart", "Your cart is empty");

export function ordersServer(setup: OrdersSetup): {
  server: Server;
  feed: OrderFeed;
} {
  const store = setup.store ?? memoryOrderStore();
  const publish = setup.publish ?? memoryPublisher().publish;
  const now = setup.now ?? (() => new Date());
  const lostEvent =
    setup.lostEvent ??
    ((orderId, problem) =>
      console.error(`orders: order ${orderId} saved, event lost:`, problem));

  const server = serve(async (request) => {
    const url = new URL(request.url ?? "/", "http://orders");
    if (url.pathname === "/health") {
      return json(200, { status: "ok" });
    }
    if (url.pathname !== "/api/v1/orders" || request.method !== "POST") {
      return error(404, "not_found", "There is nothing at this address");
    }

    const check = readOrderDetails(await readJson(request));
    if (!check.ok) {
      return error(400, check.code, check.message);
    }
    // No cookie, no cart: asking the cart service would only make one
    const cookie = request.headers.cookie ?? "";
    if (!cookie.includes("shoplab_cart=")) {
      return emptyCartReply;
    }
    const cart = await readCart(setup.cartUrl, cookie);
    if (cart.lines.length === 0) {
      return emptyCartReply;
    }

    const order = await store.save(newOrder(cart, check.details, now()));
    await emptyCart(setup.cartUrl, cookie);

    // The order is saved: a broker that is down must not undo it. The
    // event is then lost, and the service says so (docs/risk-register.md,
    // "Lost order event").
    const event = orderPlaced(order, randomUUID());
    try {
      await publish(event);
    } catch (problem) {
      lostEvent(order.id, problem);
    }
    feed.send(event);
    return json(201, { order: orderBody(order) });
  });
  const feed = orderFeed(server);
  return { server, feed };
}
