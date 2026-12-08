import { describe, expect, test } from "vitest";
import { findProducts, readProductQuery } from "./catalogue.ts";
import { products } from "./products.ts";

function query(text: string) {
  const result = readProductQuery(new URLSearchParams(text));
  if ("problem" in result) {
    throw new Error(result.problem);
  }
  return result;
}

describe("finding products", { tags: ["SL-3"] }, () => {
  test("the first page holds 12 of the 37 products, by name", () => {
    const page = findProducts(products, query(""));
    expect(page.total).toBe(37);
    expect(page.products).toHaveLength(12);
    expect(page.pageCount).toBe(4);
    expect(page.products[0].name).toBe("Baker's Twine");
  });

  test("a search for Desk finds the three desk products", () => {
    const page = findProducts(products, query("search=Desk"));
    expect(page.products.map((product) => product.name)).toEqual([
      "Desk Clock",
      "Desk Lamp",
      "Desk Mat",
    ]);
  });

  test("a category narrows the list to that category", () => {
    const page = findProducts(products, query("category=travel"));
    expect(page.total).toBe(7);
    expect(
      page.products.every((product) => product.category === "travel"),
    ).toBe(true);
  });

  test("a page past the last one returns the last page", () => {
    const page = findProducts(products, query("page=9"));
    expect(page.page).toBe(4);
    expect(page.products).toHaveLength(1);
  });
});

describe("reading the query", { tags: ["SL-3"] }, () => {
  test("an unknown sort order is refused", () => {
    expect(readProductQuery(new URLSearchParams("sort=newest"))).toEqual({
      problem: "sort must be name-asc, price-asc or price-desc",
    });
  });

  test("a limit of 0 is refused", () => {
    expect(readProductQuery(new URLSearchParams("limit=0"))).toEqual({
      problem: "limit must be a whole number from 1 to 50",
    });
  });
});
