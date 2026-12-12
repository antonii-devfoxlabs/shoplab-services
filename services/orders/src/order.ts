// An order and the event the shop publishes when one is placed (SV-14).
// The columns follow ShopLab's documented orders and order_items tables
// (/docs/database); the services have no accounts yet, so an order has
// no user.

import {
  priceCart,
  type DeliveryMethod,
} from "../../../packages/pricing/src/pricing.ts";

export type OrderLine = {
  productId: number;
  productName: string;
  unitPriceCents: number;
  quantity: number;
};

// What the checkout sends, read and checked
export type OrderDetails = {
  deliveryMethod: DeliveryMethod;
  fullName: string;
  phone: string;
  // null for pickup, as in ShopLab's orders table
  addressLine: string | null;
  city: string | null;
  postcode: string | null;
};

// An order before it is saved: the store gives it its id
export type NewOrder = OrderDetails & {
  status: "processing";
  promoCode: string | null;
  subtotalCents: number;
  discountCents: number;
  deliveryCents: number;
  totalCents: number;
  placedAt: Date;
  lines: OrderLine[];
};

export type Order = NewOrder & { id: number };

// The cart as the cart service sends it: the fields an order needs
export type CartForOrder = {
  lines: {
    productId: number;
    productName: string;
    unitPriceCents: number;
    quantity: number;
  }[];
  promoCode: string | null;
  settings: { freeDeliveryFromCents: number };
};

const deliveryMethods = ["courier", "post", "pickup"];

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export type DetailsCheck =
  | { ok: true; details: OrderDetails }
  | { ok: false; code: string; message: string };

// Reads the checkout's body. Pay on delivery: there is nothing else to
// wait for, so the order is processing the moment it is placed.
export function readOrderDetails(body: unknown): DetailsCheck {
  const fields = (body ?? {}) as Record<string, unknown>;
  const method = fields.deliveryMethod;
  if (typeof method !== "string" || !deliveryMethods.includes(method)) {
    return {
      ok: false,
      code: "invalid_delivery_method",
      message: "deliveryMethod must be courier, post or pickup",
    };
  }
  const fullName = text(fields.fullName);
  if (fullName.length === 0 || fullName.length > 100) {
    return {
      ok: false,
      code: "invalid_full_name",
      message: "fullName must be 1 to 100 characters",
    };
  }
  const pickup = method === "pickup";
  return {
    ok: true,
    details: {
      deliveryMethod: method as DeliveryMethod,
      fullName,
      phone: text(fields.phone),
      addressLine: pickup ? null : text(fields.addressLine),
      city: pickup ? null : text(fields.city),
      postcode: pickup ? null : text(fields.postcode),
    },
  };
}

// An order from the cart as it is now, priced by the shop's rules
export function newOrder(
  cart: CartForOrder,
  details: OrderDetails,
  placedAt: Date,
): NewOrder {
  const price = priceCart(
    cart.lines,
    details.deliveryMethod,
    cart.promoCode,
    cart.settings.freeDeliveryFromCents,
  );
  return {
    ...details,
    status: "processing",
    promoCode: cart.promoCode,
    ...price,
    placedAt,
    lines: cart.lines.map((line) => ({
      productId: line.productId,
      productName: line.productName,
      unitPriceCents: line.unitPriceCents,
      quantity: line.quantity,
    })),
  };
}

// The order as the orders API sends it, in the shape of ShopLab's
export function orderBody(order: Order) {
  return {
    id: order.id,
    status: order.status,
    placedAt: order.placedAt.toISOString(),
    canCancel: true,
    deliveryMethod: order.deliveryMethod,
    fullName: order.fullName,
    phone: order.phone,
    addressLine: order.addressLine,
    city: order.city,
    postcode: order.postcode,
    subtotalCents: order.subtotalCents,
    discountCents: order.discountCents,
    deliveryCents: order.deliveryCents,
    totalCents: order.totalCents,
    lines: order.lines,
  };
}

export type OrderPlaced = {
  type: "order.placed";
  // One id per event: a listener that gets the same event twice can
  // tell it is the same one
  eventId: string;
  orderId: number;
  placedAt: string;
  fullName: string;
  deliveryMethod: DeliveryMethod;
  totalCents: number;
  lines: { productId: number; productName: string; quantity: number }[];
};

// What the shop tells its other services about a new order: what they
// need to act on it, and nothing they could not use
export function orderPlaced(order: Order, eventId: string): OrderPlaced {
  return {
    type: "order.placed",
    eventId,
    orderId: order.id,
    placedAt: order.placedAt.toISOString(),
    fullName: order.fullName,
    deliveryMethod: order.deliveryMethod,
    totalCents: order.totalCents,
    lines: order.lines.map((line) => ({
      productId: line.productId,
      productName: line.productName,
      quantity: line.quantity,
    })),
  };
}
