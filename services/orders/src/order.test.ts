import { describe, expect, test } from "vitest";
import { memoryOrderStore } from "./order-store.ts";
import {
  newOrder,
  orderBody,
  orderPlaced,
  readOrderDetails,
  type CartForOrder,
} from "./order.ts";

// Lena's cart: two Desk Mats, no promo code, the shop's free-delivery
// line at €50
const lenasCart: CartForOrder = {
  lines: [
    {
      productId: 11,
      productName: "Desk Mat",
      unitPriceCents: 2200,
      quantity: 2,
    },
  ],
  promoCode: null,
  settings: { freeDeliveryFromCents: 5000 },
};

const courierDetails = {
  deliveryMethod: "courier",
  fullName: " Lena Novak ",
  phone: "+380 44 123 4567",
  addressLine: "14 Lime Street",
  city: "Kyiv",
  postcode: "01001",
};

const placedAt = new Date("2026-12-12T09:30:00.000Z");

describe("an order's details", { tags: ["SV-14"] }, () => {
  test("a courier order keeps its address, the name trimmed", () => {
    expect(readOrderDetails(courierDetails)).toEqual({
      ok: true,
      details: {
        deliveryMethod: "courier",
        fullName: "Lena Novak",
        phone: "+380 44 123 4567",
        addressLine: "14 Lime Street",
        city: "Kyiv",
        postcode: "01001",
      },
    });
  });

  test("a pickup order keeps no address", () => {
    const check = readOrderDetails({
      ...courierDetails,
      deliveryMethod: "pickup",
    });

    expect(check).toMatchObject({
      ok: true,
      details: { addressLine: null, city: null, postcode: null },
    });
  });

  test("an unknown delivery method is refused", () => {
    expect(
      readOrderDetails({ ...courierDetails, deliveryMethod: "drone" }),
    ).toEqual({
      ok: false,
      code: "invalid_delivery_method",
      message: "deliveryMethod must be courier, post or pickup",
    });
  });

  test("an empty name is refused", () => {
    expect(readOrderDetails({ ...courierDetails, fullName: "  " })).toEqual({
      ok: false,
      code: "invalid_full_name",
      message: "fullName must be 1 to 100 characters",
    });
  });

  test("no body at all is refused", () => {
    expect(readOrderDetails(undefined)).toMatchObject({ ok: false });
  });
});

describe("a new order", { tags: ["SV-14"] }, () => {
  test("is priced by the shop's rules: goods plus courier", () => {
    const check = readOrderDetails(courierDetails);
    if (!check.ok) throw new Error(check.message);

    const order = newOrder(lenasCart, check.details, placedAt);

    expect(order).toMatchObject({
      status: "processing",
      subtotalCents: 4400,
      discountCents: 0,
      deliveryCents: 499,
      totalCents: 4899,
      placedAt,
    });
  });

  test("its event names the order and what is in it", async () => {
    const check = readOrderDetails(courierDetails);
    if (!check.ok) throw new Error(check.message);
    const order = await memoryOrderStore().save(
      newOrder(lenasCart, check.details, placedAt),
    );

    expect(orderPlaced(order, "event-1")).toEqual({
      type: "order.placed",
      eventId: "event-1",
      orderId: 1,
      placedAt: "2026-12-12T09:30:00.000Z",
      fullName: "Lena Novak",
      deliveryMethod: "courier",
      totalCents: 4899,
      lines: [{ productId: 11, productName: "Desk Mat", quantity: 2 }],
    });
  });

  test("the answer gives the time in UTC and says it can be cancelled", async () => {
    const check = readOrderDetails(courierDetails);
    if (!check.ok) throw new Error(check.message);
    const order = await memoryOrderStore().save(
      newOrder(lenasCart, check.details, placedAt),
    );

    expect(orderBody(order)).toMatchObject({
      id: 1,
      placedAt: "2026-12-12T09:30:00.000Z",
      canCancel: true,
    });
  });
});
