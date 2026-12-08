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
