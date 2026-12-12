// How the orders service reads a visitor's cart and empties it, through
// the cart service, with the visitor's own cookie

import type { CartForOrder } from "./order.ts";

export async function readCart(
  cartUrl: string,
  cookie: string,
): Promise<CartForOrder> {
  const response = await fetch(`${cartUrl}/api/v1/cart`, {
    headers: { cookie },
  });
  if (!response.ok) {
    throw new Error(`The cart answered ${response.status}`);
  }
  const body = await response.json();
  return body.cart as CartForOrder;
}

export async function emptyCart(
  cartUrl: string,
  cookie: string,
): Promise<void> {
  const response = await fetch(`${cartUrl}/api/v1/cart`, {
    method: "DELETE",
    headers: { cookie },
  });
  if (!response.ok) {
    throw new Error(`The cart answered ${response.status}`);
  }
}
