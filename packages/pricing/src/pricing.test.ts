import { describe, expect, test } from "vitest";
import {
  checkPromoCode,
  deliveryCents,
  discountCents,
  priceCart,
  subtotalCents,
} from "./pricing.ts";

describe("the subtotal", { tags: ["SL-4"] }, () => {
  test("adds every line's price times its quantity", () => {
    const lines = [
      { unitPriceCents: 999, quantity: 2 },
      { unitPriceCents: 2200, quantity: 1 },
    ];
    expect(subtotalCents(lines)).toBe(4198);
  });

  test("is 0 for an empty cart", () => {
    expect(subtotalCents([])).toBe(0);
  });
});

describe("the discount", { tags: ["SL-5"] }, () => {
  test("WELCOME10 takes 10% off the goods", () => {
    expect(discountCents(4000, "WELCOME10")).toBe(400);
  });

  test("is 0 without a promo code", () => {
    expect(discountCents(4000, null)).toBe(0);
  });
});

describe("delivery", { tags: ["SL-6"] }, () => {
  test("by courier costs 4.99", () => {
    expect(deliveryCents(2000, "courier", null)).toBe(499);
  });

  test("by post costs 3.49 and to a pickup point 2.49", () => {
    expect(deliveryCents(2000, "post", null)).toBe(349);
    expect(deliveryCents(2000, "pickup", null)).toBe(249);
  });

  test("is free when the goods cost 60.00", () => {
    expect(deliveryCents(6000, "courier", null)).toBe(0);
  });

  test("is free with FREESHIP", { tags: ["SL-5"] }, () => {
    expect(deliveryCents(2000, "courier", "FREESHIP")).toBe(0);
  });

  test("is 0 for an empty cart", () => {
    expect(deliveryCents(0, "courier", null)).toBe(0);
  });

  test("is free from the line the shop sets", { tags: ["SV-9"] }, () => {
    expect(deliveryCents(1999, "courier", null, 2000)).toBe(499);
    expect(deliveryCents(2000, "courier", null, 2000)).toBe(0);
  });
});

describe("a promo code", { tags: ["SL-5"] }, () => {
  test("WELCOME10 is accepted", () => {
    expect(checkPromoCode("WELCOME10", "2026-12-08")).toEqual({
      accepted: true,
      code: "WELCOME10",
    });
  });

  test("that does not exist is refused", () => {
    expect(checkPromoCode("HALFPRICE", "2026-12-08")).toEqual({
      accepted: false,
      message: "This promo code does not exist",
    });
  });
});

describe("the price of a cart", { tags: ["SL-4", "SL-6"] }, () => {
  test("a Desk Mat by courier costs 22.00 plus 4.99", () => {
    const lines = [{ unitPriceCents: 2200, quantity: 1 }];
    expect(priceCart(lines, "courier", null)).toEqual({
      subtotalCents: 2200,
      discountCents: 0,
      deliveryCents: 499,
      totalCents: 2699,
    });
  });

  test(
    "counts free delivery from the goods after the discount",
    { tags: ["SL-5"] },
    () => {
      // 50.00 of goods, 5.00 off: 45.00 is under the threshold
      const lines = [{ unitPriceCents: 5000, quantity: 1 }];
      expect(priceCart(lines, "courier", "WELCOME10")).toEqual({
        subtotalCents: 5000,
        discountCents: 500,
        deliveryCents: 499,
        totalCents: 4999,
      });
    },
  );
});
