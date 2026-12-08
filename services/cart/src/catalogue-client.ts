// How the cart asks the catalogue service about a product. The
// catalogue answers in its documented shape, with the price in euros;
// the cart counts in cents.

import type { CartProduct } from "./cart.ts";

export type ProductLookup =
  { found: true; product: CartProduct; inStock: boolean } | { found: false };

export async function fetchProduct(
  catalogueUrl: string,
  productId: number,
): Promise<ProductLookup> {
  const response = await fetch(
    `${catalogueUrl}/api/v1/products/${productId}`,
  );
  if (response.status === 404) {
    return { found: false };
  }
  if (!response.ok) {
    throw new Error(`The catalogue answered ${response.status}`);
  }
  const body = await response.json();
  return {
    found: true,
    inStock: body.inStock,
    product: {
      id: body.id,
      name: body.name,
      slug: body.slug,
      imageUrl: body.imageUrl,
      unitPriceCents: Math.round(body.price * 100),
    },
  };
}
