// Service tests: the catalogue service started on its own, called
// over HTTP as any other program would call it

import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { close, listen } from "../../../packages/http/src/http.ts";
import { catalogueServer } from "../src/server.ts";

const server = catalogueServer();
let catalogueUrl = "";

beforeAll(async () => {
  catalogueUrl = await listen(server, 0);
});

afterAll(async () => {
  await close(server);
});

describe("the catalogue service", { tags: ["SL-3"] }, () => {
  test("returns Cable Organizer as the documentation shows it", async () => {
    const response = await fetch(`${catalogueUrl}/api/v1/products/10`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(await response.json()).toEqual({
      id: 10,
      slug: "cable-organizer",
      name: "Cable Organizer",
      description: expect.any(String),
      category: "desk",
      price: 9.99,
      currency: "EUR",
      inStock: true,
      imageUrl: "/images/products/cable-organizer.svg",
    });
  });

  test("lists the five categories in the shop's order", async () => {
    const response = await fetch(`${catalogueUrl}/api/v1/categories`);
    const body = await response.json();
    expect(
      body.categories.map((category: { name: string }) => category.name),
    ).toEqual(["Kitchen", "Desk", "Garden", "Travel", "Stationery"]);
  });

  test("searches for Desk and finds three products", async () => {
    const response = await fetch(
      `${catalogueUrl}/api/v1/products?search=Desk`,
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.total).toBe(3);
    expect(body.products[0].name).toBe("Desk Clock");
  });

  test("refuses an id that is not a number", async () => {
    const response = await fetch(`${catalogueUrl}/api/v1/products/ten`);
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("invalid_id");
  });
});

describe("the catalogue's test door", { tags: ["SV-11"] }, () => {
  const product = {
    name: "Travel Kit 7f3a",
    category: "travel",
    price: 12.5,
  };

  function makeProduct(url: string, body: unknown) {
    return fetch(`${url}/api/v1/test/products`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  test("is shut unless test hooks are on", async () => {
    // The server of this file, started as production starts it
    const response = await makeProduct(catalogueUrl, product);

    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("not_found");
  });

  test("makes a product that the catalogue then lists", async () => {
    const testServer = catalogueServer({ testHooks: true });
    const testUrl = await listen(testServer, 0);

    const made = await makeProduct(testUrl, product);
    const found = await fetch(
      `${testUrl}/api/v1/products?search=7f3a&category=travel`,
    );

    expect(made.status).toBe(201);
    const body = await made.json();
    expect(body).toEqual({
      id: 38,
      slug: "travel-kit-7f3a",
      name: "Travel Kit 7f3a",
      description: "Made by a test.",
      category: "travel",
      price: 12.5,
      currency: "EUR",
      inStock: true,
      imageUrl: null,
    });
    expect((await found.json()).products).toEqual([body]);
    await close(testServer);
  });

  test("refuses a product it cannot make, and says why", async () => {
    const testServer = catalogueServer({ testHooks: true });
    const testUrl = await listen(testServer, 0);

    const answers = await Promise.all([
      makeProduct(testUrl, { ...product, name: "" }),
      makeProduct(testUrl, { ...product, category: "toys" }),
      makeProduct(testUrl, { ...product, price: 12.505 }),
      makeProduct(testUrl, { ...product, inStock: "yes" }),
    ]);

    const problems = await Promise.all(
      answers.map(async (answer) => [
        answer.status,
        (await answer.json()).error.code,
      ]),
    );
    expect(problems).toEqual([
      [400, "invalid_product"],
      [400, "invalid_product"],
      [400, "invalid_product"],
      [400, "invalid_product"],
    ]);
    await close(testServer);
  });
});
