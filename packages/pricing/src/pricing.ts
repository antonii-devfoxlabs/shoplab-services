// ShopLab's price rules (stories SL-5 and SL-6 on /docs/requirements).
// Every amount is a whole number of cents, so no sum is ever off by a
// fraction of a cent.

export type DeliveryMethod = "courier" | "post" | "pickup";

export type PriceLine = { unitPriceCents: number; quantity: number };

export type Price = {
  subtotalCents: number;
  discountCents: number;
  deliveryCents: number;
  totalCents: number;
};

export const deliveryPrices: Record<DeliveryMethod, number> = {
  courier: 499,
  post: 349,
  pickup: 249,
};

// Delivery is free when the goods, after any discount, cost this much
export const freeDeliveryFromCents = 5000;

type PromoCode = {
  goodsPercentOff: number;
  freeDelivery: boolean;
  // The last day the code works, as YYYY-MM-DD; null when it never ends
  validThrough: string | null;
};

const promoCodes: Record<string, PromoCode> = {
  WELCOME10: { goodsPercentOff: 10, freeDelivery: false, validThrough: null },
  FREESHIP: { goodsPercentOff: 0, freeDelivery: true, validThrough: null },
  SPRING25: {
    goodsPercentOff: 10,
    freeDelivery: false,
    validThrough: "2025-05-31",
  },
};

export type PromoCheck =
  { accepted: true; code: string } | { accepted: false; message: string };

// Codes ignore upper and lower case: welcome10 is WELCOME10
export function checkPromoCode(typed: string, today: string): PromoCheck {
  const code = typed.trim().toUpperCase();
  const promo = promoCodes[code];
  if (promo === undefined) {
    return { accepted: false, message: "This promo code does not exist" };
  }
  if (promo.validThrough !== null && today > promo.validThrough) {
    return { accepted: false, message: "This promo code has expired" };
  }
  return { accepted: true, code };
}

export function subtotalCents(lines: PriceLine[]): number {
  return lines.reduce(
    (sum, line) => sum + line.unitPriceCents * line.quantity,
    0,
  );
}

// The discount is counted on the subtotal and rounded to the nearest
// cent. Delivery is never discounted.
export function discountCents(
  subtotal: number,
  promoCode: string | null,
): number {
  const promo = promoCode === null ? undefined : promoCodes[promoCode];
  if (promo === undefined) {
    return 0;
  }
  return Math.round((subtotal * promo.goodsPercentOff) / 100);
}

// The shop may move its free-delivery line while it runs (SV-9), so a
// caller can give the line it uses
export function deliveryCents(
  goodsAfterDiscount: number,
  method: DeliveryMethod,
  promoCode: string | null,
  freeFromCents = freeDeliveryFromCents,
): number {
  if (goodsAfterDiscount === 0) {
    return 0;
  }
  if (promoCode !== null && promoCodes[promoCode]?.freeDelivery) {
    return 0;
  }
  if (goodsAfterDiscount >= freeFromCents) {
    return 0;
  }
  return deliveryPrices[method];
}

export function priceCart(
  lines: PriceLine[],
  method: DeliveryMethod,
  promoCode: string | null,
  freeFromCents = freeDeliveryFromCents,
): Price {
  const subtotal = subtotalCents(lines);
  const discount = discountCents(subtotal, promoCode);
  const delivery = deliveryCents(
    subtotal - discount,
    method,
    promoCode,
    freeFromCents,
  );
  return {
    subtotalCents: subtotal,
    discountCents: discount,
    deliveryCents: delivery,
    totalCents: subtotal - discount + delivery,
  };
}
