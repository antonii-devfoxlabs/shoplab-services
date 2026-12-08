// The cart service: a visitor's cart over HTTP, found by the cookie
// shoplab_cart. It asks the catalogue service for each product it adds.

import { randomBytes } from "node:crypto";
import type { IncomingMessage } from "node:http";
import {
  error,
  json,
  readJson,
  serve,
  type Reply,
} from "../../../packages/http/src/http.ts";
import {
  checkPromoCode,
  priceCart,
} from "../../../packages/pricing/src/pricing.ts";
import {
  addProduct,
  changeQuantity,
  emptyCart,
  itemCount,
  removeLine,
  type Cart,
} from "./cart.ts";
import { fetchProduct } from "./catalogue-client.ts";

const cookieName = "shoplab_cart";

function cartBody(cart: Cart) {
  const lines = cart.lines.map((line) => ({
    itemId: line.itemId,
    productId: line.product.id,
    productName: line.product.name,
    productSlug: line.product.slug,
    imagePath: line.product.imageUrl,
    unitPriceCents: line.product.unitPriceCents,
    quantity: line.quantity,
    lineTotalCents: line.product.unitPriceCents * line.quantity,
  }));
  const priceLines = lines.map((line) => ({
    unitPriceCents: line.unitPriceCents,
    quantity: line.quantity,
  }));
  return {
    cart: {
      lines,
      itemCount: itemCount(cart),
      promoCode: cart.promoCode,
      deliveryMethod: "courier",
      price: priceCart(priceLines, "courier", cart.promoCode),
    },
  };
}

function cookieToken(request: IncomingMessage): string | undefined {
  const cookies = request.headers.cookie?.split(";") ?? [];
  for (const cookie of cookies) {
    const [name, value] = cookie.trim().split("=");
    if (name === cookieName) {
      return value;
    }
  }
  return undefined;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function cartServer(catalogueUrl: string) {
  const carts = new Map<string, Cart>();
  let lastItemId = 0;

  return serve(async (request) => {
    const url = new URL(request.url ?? "/", "http://cart");
    if (url.pathname === "/health") {
      return json(200, { status: "ok" });
    }

    // A visitor without a cart cookie gets a new cart and the cookie
    let token = cookieToken(request);
    const headers: Record<string, string> = {};
    if (token === undefined || !carts.has(token)) {
      token = randomBytes(18).toString("base64url");
      carts.set(token, emptyCart());
      headers["set-cookie"] =
        `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax`;
    }
    const cart = carts.get(token) as Cart;

    const save = (status: number, changed: Cart): Reply => {
      carts.set(token, changed);
      return { status, body: cartBody(changed), headers };
    };
    const refuse = (reply: Reply): Reply => ({ ...reply, headers });

    if (url.pathname === "/api/v1/cart" && request.method === "GET") {
      return save(200, cart);
    }

    if (url.pathname === "/api/v1/cart/items" && request.method === "POST") {
      const body = (await readJson(request)) as
        { productId?: unknown; quantity?: unknown } | undefined;
      const productId = Number(body?.productId);
      const quantity = Number(body?.quantity ?? 1);
      const lookup = await fetchProduct(catalogueUrl, productId);
      if (!lookup.found) {
        return refuse(error(404, "not_found", "No product has this id"));
      }
      if (!lookup.inStock) {
        return refuse(
          error(409, "out_of_stock", "This product is out of stock"),
        );
      }
      const change = addProduct(
        cart,
        lookup.product,
        quantity,
        lastItemId + 1,
      );
      if ("problem" in change) {
        return refuse(error(400, "invalid_quantity", change.problem));
      }
      lastItemId += 1;
      return save(201, change.cart);
    }

    const lineMatch = /^\/api\/v1\/cart\/items\/([0-9]+)$/.exec(url.pathname);
    if (lineMatch !== null) {
      const itemId = Number(lineMatch[1]);
      if (!cart.lines.some((line) => line.itemId === itemId)) {
        return refuse(error(404, "not_found", "No cart line has this id"));
      }
      if (request.method === "DELETE") {
        return save(200, removeLine(cart, itemId));
      }
      if (request.method === "PATCH") {
        const body = (await readJson(request)) as
          { quantity?: unknown } | undefined;
        const change = changeQuantity(cart, itemId, Number(body?.quantity));
        if ("problem" in change) {
          return refuse(error(400, "invalid_quantity", change.problem));
        }
        return save(200, change.cart);
      }
    }

    if (url.pathname === "/api/v1/cart/promo" && request.method === "POST") {
      const body = (await readJson(request)) as
        { code?: unknown } | undefined;
      const check = checkPromoCode(String(body?.code ?? ""), today());
      if (!check.accepted) {
        return refuse(error(400, "promo_refused", check.message));
      }
      return save(200, { ...cart, promoCode: check.code });
    }

    return refuse(
      error(404, "not_found", "There is nothing at this address"),
    );
  });
}
