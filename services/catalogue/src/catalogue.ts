// The catalogue's rules (story SL-3 and GET /api/v1/products on
// /docs/api): search, category, sort order and pages.

import { categories, type Product } from "./products.ts";

export const sortOrders = ["name-asc", "price-asc", "price-desc"] as const;

export type SortOrder = (typeof sortOrders)[number];

export type ProductQuery = {
  search: string;
  category: string | null;
  sort: SortOrder;
  page: number;
  limit: number;
};

export type ProductPage = {
  products: Product[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
};

export type QueryProblem = { problem: string };

const defaultLimit = 12;
const maximumLimit = 50;

function wholeNumber(value: string): number | null {
  return /^[0-9]+$/.test(value) ? Number(value) : null;
}

// Turns the query string into a query, or names the first value that
// is not allowed
export function readProductQuery(
  parameters: URLSearchParams,
): ProductQuery | QueryProblem {
  const category = parameters.get("category");
  if (
    category !== null &&
    !categories.some((known) => known.slug === category)
  ) {
    return {
      problem:
        "category must be one of kitchen, desk, garden, travel, stationery",
    };
  }

  const sort = parameters.get("sort") ?? "name-asc";
  if (!sortOrders.includes(sort as SortOrder)) {
    return { problem: "sort must be name-asc, price-asc or price-desc" };
  }

  const page = wholeNumber(parameters.get("page") ?? "1");
  if (page === null || page < 1) {
    return { problem: "page must be a whole number from 1" };
  }

  const limit = wholeNumber(parameters.get("limit") ?? `${defaultLimit}`);
  if (limit === null || limit < 1 || limit > maximumLimit) {
    return { problem: "limit must be a whole number from 1 to 50" };
  }

  return {
    search: parameters.get("search") ?? "",
    category,
    sort: sort as SortOrder,
    page,
    limit,
  };
}

function byName(first: Product, second: Product): number {
  return first.name.localeCompare(second.name, "en");
}

const comparers: Record<
  SortOrder,
  (first: Product, second: Product) => number
> = {
  "name-asc": byName,
  "price-asc": (first, second) =>
    first.priceCents - second.priceCents || byName(first, second),
  "price-desc": (first, second) =>
    second.priceCents - first.priceCents || byName(first, second),
};

// Search looks in product names only, ignoring case and the spaces
// around the words
export function findProducts(
  allProducts: Product[],
  query: ProductQuery,
): ProductPage {
  const term = query.search.trim().toLowerCase();
  const found = allProducts
    .filter((product) => product.name.toLowerCase().includes(term))
    .filter(
      (product) =>
        query.category === null || product.category === query.category,
    )
    .toSorted(comparers[query.sort]);

  const pageCount = Math.max(1, Math.ceil(found.length / query.limit));
  // A page past the last one returns the last page
  const page = Math.min(query.page, pageCount);
  const start = (page - 1) * query.limit;
  return {
    products: found.slice(start, start + query.limit),
    total: found.length,
    page,
    limit: query.limit,
    pageCount,
  };
}
