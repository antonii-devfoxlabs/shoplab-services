// The cart service: a visitor's cart over HTTP, found by the cookie
// shoplab_cart. It asks the catalogue service for each product it adds,
// and keeps the carts in a CartStore.

import { randomBytes } from "node:crypto";
import type { IncomingMessage } from "node:http";
import {
  error,
  json,
  readForm,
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
import { memoryCartStore, type CartStore } from "./cart-store.ts";
import { cartTurns } from "./cart-turns.ts";
import { fetchProduct } from "./catalogue-client.ts";
import { quoteFileName, quotePdf } from "./quote.ts";
import {
  noMailServer,
  quoteEmailJobs,
  readQuoteEmail,
  type QuoteEmailJobs,
} from "./quote-emails.ts";
import {
  defaultSettings,
  readSettingsChange,
  type ShopSettings,
} from "./settings.ts";
import { readShoppingList } from "./shopping-list.ts";

const cookieName = "shoplab_cart";

// The largest shopping list the cart takes (SV-7): 100 kB
export const maximumListBytes = 100_000;

// The settings one cart lives by: the shop's, with the cart's own on top
function settingsOf(cart: Cart, shop: ShopSettings): ShopSettings {
  return { ...shop, ...cart.settings };
}

function cartBody(cart: Cart, shop: ShopSettings) {
  const settings = settingsOf(cart, shop);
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
      price: priceCart(
        priceLines,
        "courier",
        cart.promoCode,
        settings.freeDeliveryFromCents,
      ),
      settings,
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

export function cartServer(
  catalogueUrl: string,
  store: CartStore = memoryCartStore(),
  quoteEmails: QuoteEmailJobs = quoteEmailJobs(noMailServer, 0),
) {
  // One copy of the settings for the whole shop, kept in memory: every
  // cart reads it, and a restart of the service starts from the defaults
  let shopSettings: ShopSettings = { ...defaultSettings };
  const turns = cartTurns();

  return serve(async (request) => {
    const url = new URL(request.url ?? "/", "http://cart");
    if (url.pathname === "/health") {
      return json(200, { status: "ok" });
    }

    // The shop's settings (SV-9): a change here reaches every cart
    if (url.pathname === "/api/v1/settings") {
      if (request.method === "PUT") {
        const reading = readSettingsChange(await readJson(request));
        if ("problem" in reading) {
          return error(400, "invalid_settings", reading.problem);
        }
        shopSettings = { ...shopSettings, ...reading.change };
      }
      return json(200, { settings: shopSettings });
    }

    // A quote email's job (SV-10): its status, for whoever has its address
    const jobMatch = /^\/api\/v1\/cart\/quote-emails\/([\w-]+)$/.exec(
      url.pathname,
    );
    if (jobMatch !== null && request.method === "GET") {
      const job = quoteEmails.find(jobMatch[1]);
      if (job === undefined) {
        return error(404, "not_found", "No quote email has this id");
      }
      return json(200, { job });
    }

    // Requests for one cart take turns (cart-turns.ts), so two changes
    // at the same time cannot drop one another
    const cookie = cookieToken(request);
    if (cookie === undefined) {
      return cartRequest(request, url, undefined);
    }
    return turns.take(cookie, () => cartRequest(request, url, cookie));
  });

  async function cartRequest(
    request: IncomingMessage,
    url: URL,
    cookie: string | undefined,
  ): Promise<Reply> {
    // A visitor without a cart cookie gets a new cart and the cookie
    let token = cookie;
    const headers: Record<string, string> = {};
    let cart = token === undefined ? undefined : await store.load(token);
    if (token === undefined || cart === undefined) {
      token = randomBytes(18).toString("base64url");
      cart = emptyCart();
      await store.save(token, cart);
      headers["set-cookie"] =
        `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax`;
    }
    const cartToken = token;

    const save = async (status: number, changed: Cart): Promise<Reply> => {
      await store.save(cartToken, changed);
      return { status, body: cartBody(changed, shopSettings), headers };
    };
    const refuse = (reply: Reply): Reply => ({ ...reply, headers });

    if (url.pathname === "/api/v1/cart" && request.method === "GET") {
      return save(200, cart);
    }

    // Empties the cart, as the orders service does once an order is
    // placed (SV-14). The promo code goes with the lines; the cart's own
    // settings stay.
    if (url.pathname === "/api/v1/cart" && request.method === "DELETE") {
      return save(200, { ...emptyCart(), settings: cart.settings });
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
        await store.nextItemId(),
      );
      if ("problem" in change) {
        return refuse(error(400, "invalid_quantity", change.problem));
      }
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

    // The cart's own settings (SV-9): they win for this cart alone
    if (
      url.pathname === "/api/v1/cart/settings" &&
      request.method === "PUT"
    ) {
      const reading = readSettingsChange(await readJson(request));
      if ("problem" in reading) {
        return refuse(error(400, "invalid_settings", reading.problem));
      }
      const settings = { ...cart.settings, ...reading.change };
      return save(200, { ...cart, settings });
    }

    // A shopping list fills the cart whole, or not at all (SV-7)
    if (url.pathname === "/api/v1/cart/list" && request.method === "POST") {
      const form = await readForm(request);
      const file = form?.get("list");
      if (!(file instanceof File)) {
        return refuse(
          error(400, "invalid_list", "Send the list as a file named list"),
        );
      }
      if (file.size > maximumListBytes) {
        return refuse(
          error(413, "file_too_large", "The list is larger than 100 kB"),
        );
      }
      const reading = readShoppingList(await file.text());
      if ("problem" in reading) {
        return refuse(error(400, "invalid_list", reading.problem));
      }
      // One line the cart cannot take refuses the whole list, by its number
      const refuseLine = (lineNumber: number, problem: string) =>
        refuse(error(400, "invalid_list", `Line ${lineNumber}: ${problem}`));
      let filled = cart;
      for (const line of reading.lines) {
        const lookup = await fetchProduct(catalogueUrl, line.productId);
        if (!lookup.found) {
          return refuseLine(
            line.lineNumber,
            `no product has the id ${line.productId}`,
          );
        }
        if (!lookup.inStock) {
          return refuseLine(
            line.lineNumber,
            `${lookup.product.name} is out of stock`,
          );
        }
        const change = addProduct(
          filled,
          lookup.product,
          line.quantity,
          await store.nextItemId(),
        );
        if ("problem" in change) {
          return refuseLine(line.lineNumber, change.problem);
        }
        filled = change.cart;
      }
      return save(201, filled);
    }

    // The cart as a PDF file to download (SV-8), while its flag is on
    if (
      url.pathname === "/api/v1/cart/quote" &&
      request.method === "GET" &&
      settingsOf(cart, shopSettings).quoteDownload
    ) {
      if (cart.lines.length === 0) {
        return refuse(
          error(
            409,
            "cart_empty",
            "The cart is empty: there is nothing to quote",
          ),
        );
      }
      const now = new Date();
      const fileName = quoteFileName(now);
      return {
        status: 200,
        body: await quotePdf(cartBody(cart, shopSettings).cart, now),
        headers: {
          ...headers,
          "content-type": "application/pdf",
          "content-disposition": `attachment; filename="${fileName}"`,
        },
      };
    }

    // The quote by email (SV-10): the cart answers at once, and a job
    // sends the email later. Location is the address of the job's status.
    if (
      url.pathname === "/api/v1/cart/quote-emails" &&
      request.method === "POST"
    ) {
      const reading = readQuoteEmail(await readJson(request));
      if ("problem" in reading) {
        return refuse(error(400, "invalid_email", reading.problem));
      }
      if (cart.lines.length === 0) {
        return refuse(
          error(
            409,
            "cart_empty",
            "The cart is empty: there is nothing to quote",
          ),
        );
      }
      const quoted = cartBody(cart, shopSettings).cart;
      const job = quoteEmails.start(reading.email, async () => {
        const now = new Date();
        return {
          fileName: quoteFileName(now),
          content: await quotePdf(quoted, now),
        };
      });
      return {
        status: 202,
        body: { job },
        headers: {
          ...headers,
          location: `/api/v1/cart/quote-emails/${job.id}`,
        },
      };
    }

    return refuse(
      error(404, "not_found", "There is nothing at this address"),
    );
  }
}
