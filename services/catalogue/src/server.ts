// The catalogue service: ShopLab's products and categories over HTTP

import {
  error,
  json,
  serve,
  type Reply,
} from "../../../packages/http/src/http.ts";
import { findProducts, readProductQuery } from "./catalogue.ts";
import { categories, products, type Product } from "./products.ts";

// A product as the API documentation describes it: the price in euros
function productBody(product: Product) {
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    category: product.category,
    price: product.priceCents / 100,
    currency: "EUR",
    inStock: product.inStock,
    imageUrl: product.imageUrl,
  };
}

function productList(parameters: URLSearchParams): Reply {
  const query = readProductQuery(parameters);
  if ("problem" in query) {
    return error(400, "invalid_query", query.problem);
  }
  const page = findProducts(products, query);
  return json(200, { ...page, products: page.products.map(productBody) });
}

function oneProduct(id: string): Reply {
  if (!/^[1-9][0-9]*$/.test(id)) {
    return error(400, "invalid_id", "The id must be a positive whole number");
  }
  const product = products.find((known) => known.id === Number(id));
  if (product === undefined) {
    return error(404, "not_found", "No product has this id");
  }
  return json(200, productBody(product));
}

export function catalogueServer() {
  return serve(async (request) => {
    const url = new URL(request.url ?? "/", "http://catalogue");
    if (request.method !== "GET") {
      return error(405, "method_not_allowed", "Only GET is allowed here");
    }
    if (url.pathname === "/health") {
      return json(200, { status: "ok" });
    }
    if (url.pathname === "/api/v1/categories") {
      return json(200, { categories });
    }
    if (url.pathname === "/api/v1/products") {
      return productList(url.searchParams);
    }
    const match = /^\/api\/v1\/products\/([^/]+)$/.exec(url.pathname);
    if (match !== null) {
      return oneProduct(match[1]);
    }
    return error(404, "not_found", "There is nothing at this address");
  });
}
