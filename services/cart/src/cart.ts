// The cart's rules (story SL-4 on /docs/requirements): lines, and the
// quantity of each from 1 to 10

import type { ShopSettings } from "./settings.ts";

export type CartProduct = {
  id: number;
  name: string;
  slug: string;
  imageUrl: string | null;
  unitPriceCents: number;
};

export type CartLine = {
  itemId: number;
  product: CartProduct;
  quantity: number;
};

export type Cart = {
  lines: CartLine[];
  promoCode: string | null;
  // The cart's own value of a shop setting, which wins for this cart
  // alone (SV-9). A cart saved before SV-9 has none.
  settings?: Partial<ShopSettings>;
};

export const maximumQuantity = 10;

export type CartChange = { cart: Cart } | { problem: string };

const quantityProblem = "The quantity must be a whole number from 1 to 10";

function allowedQuantity(quantity: number): boolean {
  return (
    Number.isInteger(quantity) && quantity >= 1 && quantity <= maximumQuantity
  );
}

export function emptyCart(): Cart {
  return { lines: [], promoCode: null };
}

// Adding a product that is already in the cart adds to its quantity
export function addProduct(
  cart: Cart,
  product: CartProduct,
  quantity: number,
  nextItemId: number,
): CartChange {
  const existing = cart.lines.find((line) => line.product.id === product.id);
  const newQuantity = (existing?.quantity ?? 0) + quantity;
  if (!allowedQuantity(quantity) || !allowedQuantity(newQuantity)) {
    return { problem: quantityProblem };
  }
  if (existing !== undefined) {
    return changeQuantity(cart, existing.itemId, newQuantity);
  }
  const line = { itemId: nextItemId, product, quantity };
  return { cart: { ...cart, lines: [...cart.lines, line] } };
}

export function changeQuantity(
  cart: Cart,
  itemId: number,
  quantity: number,
): CartChange {
  if (!allowedQuantity(quantity)) {
    return { problem: quantityProblem };
  }
  const lines = cart.lines.map((line) =>
    line.itemId === itemId ? { ...line, quantity } : line,
  );
  return { cart: { ...cart, lines } };
}

export function removeLine(cart: Cart, itemId: number): Cart {
  const lines = cart.lines.filter((line) => line.itemId !== itemId);
  return { ...cart, lines };
}

export function itemCount(cart: Cart): number {
  return cart.lines.reduce((sum, line) => sum + line.quantity, 0);
}
