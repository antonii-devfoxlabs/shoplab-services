// The catalogue service: ShopLab's products and categories over HTTP

import {
  error,
  json,
  readJson,
  serve,
  type Reply,
} from "../../../packages/http/src/http.ts";
import { findProducts, readProductQuery } from "./catalogue.ts";
import { answerGraphql } from "./graphql.ts";
import {
  categories,
  products as knownProducts,
  type Product,
} from "./products.ts";
import { readTestProduct } from "./test-door.ts";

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

function productList(
  products: Product[],
  parameters: URLSearchParams,
): Reply {
  const query = readProductQuery(parameters);
  if ("problem" in query) {
    return error(400, "invalid_query", query.problem);
  }
  const page = findProducts(products, query);
  return json(200, { ...page, products: page.products.map(productBody) });
}

function oneProduct(products: Product[], id: string): Reply {
  if (!/^[1-9][0-9]*$/.test(id)) {
    return error(400, "invalid_id", "The id must be a positive whole number");
  }
  const product = products.find((known) => known.id === Number(id));
  if (product === undefined) {
    return error(404, "not_found", "No product has this id");
  }
  return json(200, productBody(product));
}

export type CatalogueOptions = {
  // The test door (SV-11): on only where TEST_HOOKS=on, in a test
  // environment. Off, its address does not exist.
  testHooks?: boolean;
  // The list the server reads and the test door adds to. main.ts gives
  // the HTTP and the gRPC server one list, so both see the same products
  products?: Product[];
};

export function catalogueServer({
  testHooks = false,
  // Unless given one, each server keeps its own list, so a product a
  // test makes stays in the server it was made in
  products = [...knownProducts],
}: CatalogueOptions = {}) {
  return serve(async (request) => {
    const url = new URL(request.url ?? "/", "http://catalogue");
    if (
      testHooks &&
      request.method === "POST" &&
      url.pathname === "/api/v1/test/products"
    ) {
      const product = readTestProduct(await readJson(request), products);
      if ("problem" in product) {
        return error(400, "invalid_product", product.problem);
      }
      products.push(product);
      return json(201, productBody(product));
    }
    // A shut door looks like no door at all
    if (url.pathname.startsWith("/api/v1/test/")) {
      return error(404, "not_found", "There is nothing at this address");
    }
    // The GraphQL door (SV-12) reads its query from a POST body
    if (url.pathname === "/graphql") {
      if (request.method !== "POST") {
        return error(405, "method_not_allowed", "Only POST is allowed here");
      }
      return answerGraphql(await readJson(request), products);
    }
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
      return productList(products, url.searchParams);
    }
    const match = /^\/api\/v1\/products\/([^/]+)$/.exec(url.pathname);
    if (match !== null) {
      return oneProduct(products, match[1]);
    }
    return error(404, "not_found", "There is nothing at this address");
  });
}
