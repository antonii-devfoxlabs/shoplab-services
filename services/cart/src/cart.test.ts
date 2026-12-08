import { describe, expect, test } from "vitest";
import {
  addProduct,
  changeQuantity,
  emptyCart,
  itemCount,
  removeLine,
  type Cart,
  type CartProduct,
} from "./cart.ts";

const deskMat: CartProduct = {
  id: 11,
  name: "Desk Mat",
  slug: "desk-mat",
  imageUrl: "/images/products/desk-mat.svg",
  unitPriceCents: 2200,
};

function cartOf(change: ReturnType<typeof addProduct>): Cart {
  if ("problem" in change) {
    throw new Error(change.problem);
  }
  return change.cart;
}

describe("the cart", { tags: ["SL-4"] }, () => {
  test("adding a product makes a line with its quantity", () => {
    const cart = cartOf(addProduct(emptyCart(), deskMat, 2, 1));
    expect(cart.lines).toEqual([
      { itemId: 1, product: deskMat, quantity: 2 },
    ]);
    expect(itemCount(cart)).toBe(2);
  });

  test("adding the same product again adds to its line", () => {
    const once = cartOf(addProduct(emptyCart(), deskMat, 2, 1));
    const twice = cartOf(addProduct(once, deskMat, 3, 2));
    expect(twice.lines).toHaveLength(1);
    expect(twice.lines[0].quantity).toBe(5);
  });

  test("a line's quantity can be changed", () => {
    const cart = cartOf(addProduct(emptyCart(), deskMat, 1, 1));
    const changed = cartOf(changeQuantity(cart, 1, 4));
    expect(itemCount(changed)).toBe(4);
  });

  test("removing the only line empties the cart", () => {
    const cart = cartOf(addProduct(emptyCart(), deskMat, 1, 1));
    expect(removeLine(cart, 1).lines).toEqual([]);
  });
});
