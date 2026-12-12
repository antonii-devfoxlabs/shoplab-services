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
import { memoryCartStore } from "../src/cart-store.ts";
import {
  noMailServer,
  quoteEmailJobs,
  type SendQuote,
} from "../src/quote-emails.ts";
import { cartServer, maximumListBytes } from "../src/server.ts";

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

  test(
    "emptying a cart leaves no lines in it",
    { tags: ["SV-14"] },
    async () => {
      const addToCart = await cartWith(fakeCatalogue([deskMat]));
      const added = await addToCart(11);
      const cookie = added.headers.get("set-cookie") ?? "";
      const cartUrl = new URL(added.url).origin;

      const emptied = await fetch(`${cartUrl}/api/v1/cart`, {
        method: "DELETE",
        headers: { cookie },
      });

      expect(emptied.status).toBe(200);
      const read = await fetch(`${cartUrl}/api/v1/cart`, {
        headers: { cookie },
      });
      expect((await read.json()).cart.lines).toEqual([]);
    },
  );
});

// Two requests for one cart at the same time: two tabs of one visitor,
// each adding a product. The catalogue answers a little later, as over
// a network, so both requests wait for it at once.
describe("two changes to one cart at once", () => {
  const cableOrganizer = {
    ...deskMat,
    id: 10,
    slug: "cable-organizer",
    name: "Cable Organizer",
    price: 15,
    imageUrl: "/images/products/cable-organizer.svg",
  };

  test(
    "two products added at once both stay in the cart",
    { tags: ["SL-4"] },
    async () => {
      const catalogue = fakeCatalogue([deskMat, cableOrganizer]);
      const standIn = serve(async (request) => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        return catalogue(request.url ?? "/");
      });
      const cart = cartServer(await listen(standIn, 0));
      const cartUrl = await listen(cart, 0);
      running.push(cart, standIn);
      const first = await fetch(`${cartUrl}/api/v1/cart`);
      const cookie = String(first.headers.get("set-cookie")).split(";")[0];
      const add = (productId: number) =>
        fetch(`${cartUrl}/api/v1/cart/items`, {
          method: "POST",
          headers: { cookie, "content-type": "application/json" },
          body: JSON.stringify({ productId, quantity: 1 }),
        });

      const answers = await Promise.all([add(11), add(10)]);

      expect(answers.map((answer) => answer.status)).toEqual([201, 201]);
      const read = await fetch(`${cartUrl}/api/v1/cart`, {
        headers: { cookie },
      });
      const names = (await read.json()).cart.lines.map(
        (line: { productName: string }) => line.productName,
      );
      expect(names.toSorted()).toEqual(["Cable Organizer", "Desk Mat"]);
    },
  );
});

// A shopping list fills the cart (SV-7), and the cart comes back as a
// quote to download (SV-8). Each test sends the file a browser would.
describe("files: a shopping list and a quote", () => {
  const cableOrganizer = {
    ...deskMat,
    id: 10,
    slug: "cable-organizer",
    name: "Cable Organizer",
    price: 9.99,
  };

  // Starts the cart, and gives back its address
  async function startCart() {
    const standIn = serve(async (request) =>
      fakeCatalogue([deskMat, cableOrganizer])(request.url ?? "/"),
    );
    const cart = cartServer(await listen(standIn, 0));
    const cartUrl = await listen(cart, 0);
    running.push(cart, standIn);
    return cartUrl;
  }

  // Sends a file as the field "list" of a form, as a browser sends it
  function uploadList(cartUrl: string, file: Blob, cookie = "") {
    const form = new FormData();
    form.append("list", file, "office-list.csv");
    return fetch(`${cartUrl}/api/v1/cart/list`, {
      method: "POST",
      headers: { cookie },
      body: form,
    });
  }

  test("a shopping list fills the cart", { tags: ["SV-7"] }, async () => {
    const cartUrl = await startCart();
    const list = new Blob(["productId,quantity\n11,3\n10,4\n"], {
      type: "text/csv",
    });

    const response = await uploadList(cartUrl, list);

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.cart.itemCount).toBe(7);
  });

  test(
    "a list with a product the shop does not sell is refused by its line",
    { tags: ["SV-7"] },
    async () => {
      const cartUrl = await startCart();
      const list = new Blob(["productId,quantity\n11,3\n999,1\n"]);

      const response = await uploadList(cartUrl, list);

      expect(response.status).toBe(400);
      expect((await response.json()).error.message).toBe(
        "Line 3: no product has the id 999",
      );
    },
  );

  test(
    "a list larger than 100 kB is refused",
    { tags: ["SV-7"] },
    async () => {
      const cartUrl = await startCart();
      const list = new Blob([new Uint8Array(maximumListBytes + 1)]);

      const response = await uploadList(cartUrl, list);

      expect(response.status).toBe(413);
      expect((await response.json()).error.code).toBe("file_too_large");
    },
  );

  test(
    "the quote comes as a PDF file to download",
    {
      tags: ["SV-8"],
    },
    async () => {
      const cartUrl = await startCart();
      const list = new Blob(["productId,quantity\n11,3\n"]);
      const filled = await uploadList(cartUrl, list);
      const cookie = filled.headers.get("set-cookie")?.split(";")[0] ?? "";

      const response = await fetch(`${cartUrl}/api/v1/cart/quote`, {
        headers: { cookie },
      });

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("application/pdf");
      expect(response.headers.get("content-disposition")).toMatch(
        /^attachment; filename="shoplab-quote-\d{4}-\d{2}-\d{2}\.pdf"$/,
      );
      const start = Buffer.from(await response.arrayBuffer()).subarray(0, 5);
      expect(start.toString()).toBe("%PDF-");
    },
  );
});

// The shop's settings (SV-9): one copy for every cart, and a cart's own
// value, which wins for that cart alone
describe("the shop's settings", () => {
  // A visitor sends a request with its own cart cookie, once it has one
  type Visitor = (
    method: string,
    path: string,
    body?: unknown,
  ) => Promise<Response>;

  // Starts the cart, and gives back a way to make a new visitor
  async function startCart(): Promise<() => Visitor> {
    const standIn = serve(async (request) =>
      fakeCatalogue([deskMat])(request.url ?? "/"),
    );
    const cart = cartServer(await listen(standIn, 0));
    const cartUrl = await listen(cart, 0);
    running.push(cart, standIn);
    return () => {
      let cookie = "";
      return async (method: string, path: string, body?: unknown) => {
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
    };
  }

  async function deliveryCentsAfterAddingDeskMat(visitor: Visitor) {
    const response = await visitor("POST", "/api/v1/cart/items", {
      productId: 11,
    });
    return (await response.json()).cart.price.deliveryCents;
  }

  test(
    "a change to the shop's settings reaches every cart",
    { tags: ["SV-9"] },
    async () => {
      const newVisitor = await startCart();
      const marketing = newVisitor();
      const customer = newVisitor();

      await marketing("PUT", "/api/v1/settings", {
        freeDeliveryFromCents: 2000,
      });

      expect(await deliveryCentsAfterAddingDeskMat(customer)).toBe(0);
    },
  );

  test(
    "a cart's own setting wins for that cart alone",
    { tags: ["SV-9"] },
    async () => {
      const newVisitor = await startCart();
      const pinned = newVisitor();
      const other = newVisitor();

      await pinned("PUT", "/api/v1/cart/settings", {
        freeDeliveryFromCents: 2000,
      });

      expect(await deliveryCentsAfterAddingDeskMat(pinned)).toBe(0);
      expect(await deliveryCentsAfterAddingDeskMat(other)).toBe(499);
    },
  );

  test(
    "with the quote switched off, only a cart that keeps it on has one",
    { tags: ["SV-9", "SV-8"] },
    async () => {
      const newVisitor = await startCart();
      const keepsQuote = newVisitor();
      const other = newVisitor();
      await keepsQuote("PUT", "/api/v1/cart/settings", {
        quoteDownload: true,
      });
      await keepsQuote("POST", "/api/v1/cart/items", { productId: 11 });
      await other("POST", "/api/v1/cart/items", { productId: 11 });

      await other("PUT", "/api/v1/settings", { quoteDownload: false });

      expect((await keepsQuote("GET", "/api/v1/cart/quote")).status).toBe(
        200,
      );
      expect((await other("GET", "/api/v1/cart/quote")).status).toBe(404);
    },
  );

  test(
    "a setting of the wrong type changes nothing",
    { tags: ["SV-9"] },
    async () => {
      const visitor = (await startCart())();

      const forShop = await visitor("PUT", "/api/v1/settings", {
        quoteDownload: "no",
      });
      const forCart = await visitor("PUT", "/api/v1/cart/settings", {
        freeDeliveryFromCents: -1,
      });

      expect(forShop.status).toBe(400);
      expect((await forShop.json()).error.code).toBe("invalid_settings");
      expect(forCart.status).toBe(400);
      const shop = await visitor("GET", "/api/v1/settings");
      expect(await shop.json()).toEqual({
        settings: { freeDeliveryFromCents: 5000, quoteDownload: true },
      });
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

// The quote by email (SV-10): the cart answers at once, and a background
// job sends the email. A fake mail server takes each email in its place.
describe("the quote by email", () => {
  async function startCart(sendQuote: SendQuote) {
    const standIn = serve(async (request) =>
      fakeCatalogue([deskMat])(request.url ?? "/"),
    );
    const cart = cartServer(
      await listen(standIn, 0),
      memoryCartStore(),
      quoteEmailJobs(sendQuote, 0),
    );
    const cartUrl = await listen(cart, 0);
    running.push(cart, standIn);
    let cookie = "";
    return async (method: string, path: string, body?: unknown) => {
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

  test(
    "the cart answers 202 at once, and the job's status follows the work",
    { tags: ["SV-10"] },
    async () => {
      const inbox: string[] = [];
      const visitor = await startCart(async (email, quote) => {
        inbox.push(`${email} ${quote.fileName}`);
      });
      await visitor("POST", "/api/v1/cart/items", { productId: 11 });

      const answer = await visitor("POST", "/api/v1/cart/quote-emails", {
        email: "kofi@example.com",
      });

      expect(answer.status).toBe(202);
      expect((await answer.json()).job.status).toBe("pending");
      const location = answer.headers.get("location") ?? "";
      expect(location).toMatch(/^\/api\/v1\/cart\/quote-emails\/[\w-]+$/);
      await expect
        .poll(async () => {
          const job = await visitor("GET", location);
          return (await job.json()).job.status;
        })
        .toBe("sent");
      expect(inbox).toHaveLength(1);
    },
  );

  test(
    "a job whose email cannot go says failed, and why",
    { tags: ["SV-10"] },
    async () => {
      const visitor = await startCart(noMailServer);
      await visitor("POST", "/api/v1/cart/items", { productId: 11 });
      const answer = await visitor("POST", "/api/v1/cart/quote-emails", {
        email: "kofi@example.com",
      });
      const location = answer.headers.get("location") ?? "";

      await expect
        .poll(async () => (await (await visitor("GET", location)).json()).job)
        .toMatchObject({
          status: "failed",
          problem: "No mail server is set up for quotes",
        });
    },
  );

  test(
    "an empty cart, an address without @ and an unknown job are refused",
    { tags: ["SV-10"] },
    async () => {
      const visitor = await startCart(noMailServer);

      const empty = await visitor("POST", "/api/v1/cart/quote-emails", {
        email: "kofi@example.com",
      });
      const noAt = await visitor("POST", "/api/v1/cart/quote-emails", {
        email: "kofi",
      });
      const unknown = await visitor(
        "GET",
        "/api/v1/cart/quote-emails/no-such-job",
      );

      expect(empty.status).toBe(409);
      expect((await empty.json()).error.code).toBe("cart_empty");
      expect(noAt.status).toBe(400);
      expect((await noAt.json()).error.code).toBe("invalid_email");
      expect(unknown.status).toBe(404);
      expect((await unknown.json()).error.code).toBe("not_found");
    },
  );
});
