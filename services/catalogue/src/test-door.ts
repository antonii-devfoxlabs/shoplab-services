// The catalogue's test door (SV-11): when it is open, and what a test
// may ask it to make

import { categories, type Product } from "./products.ts";

// Open only where the environment says "on". Production never sets
// TEST_HOOKS, so there the door stays shut.
export function testHooksOn(environment: NodeJS.ProcessEnv): boolean {
  return environment.TEST_HOOKS === "on";
}

export type ProductProblem = { problem: string };

function slugOf(name: string): string {
  return name
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-|-$/g, "");
}

// Reads the product a test asks for, in the shape the products API
// shows, with the price in euros; or names the first value that is not
// allowed. The new product gets the next free id.
export function readTestProduct(
  body: unknown,
  known: Product[],
): Product | ProductProblem {
  const fields = (body ?? {}) as Record<string, unknown>;
  const { name, category, price, inStock = true } = fields;
  if (typeof name !== "string" || name.trim() === "" || name.length > 80) {
    return { problem: "name must be text of 1 to 80 characters" };
  }
  if (!categories.some((known) => known.slug === category)) {
    return {
      problem:
        "category must be one of kitchen, desk, garden, travel, stationery",
    };
  }
  if (
    typeof price !== "number" ||
    price <= 0 ||
    Math.abs(price * 100 - Math.round(price * 100)) > 1e-6
  ) {
    return { problem: "price must be a number of euros above 0, as 12.50" };
  }
  if (typeof inStock !== "boolean") {
    return { problem: "inStock must be true or false" };
  }
  return {
    id: Math.max(...known.map((product) => product.id)) + 1,
    slug: slugOf(name),
    name: name.trim(),
    description: "Made by a test.",
    category: category as string,
    priceCents: Math.round(price * 100),
    inStock,
    imageUrl: null,
  };
}
