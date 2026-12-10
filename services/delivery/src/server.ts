// The delivery service: books the courier for an order that goes by
// courier (SL-7). The part of the shop that places orders calls it. That
// part is not one of these services yet, so for now you call it yourself.

import {
  error,
  json,
  readJson,
  serve,
} from "../../../packages/http/src/http.ts";
import { bookCourier, type Booking, type Courier } from "./courier-client.ts";

function isBooking(body: unknown): body is Booking {
  const booking = body as Partial<Booking> | undefined;
  return (
    typeof booking?.orderId === "number" &&
    typeof booking.phone === "string" &&
    typeof booking.address === "string" &&
    typeof booking.collectCents === "number"
  );
}

export function deliveryServer(courier: Courier) {
  return serve(async (request) => {
    const url = new URL(request.url ?? "/", "http://delivery");
    if (url.pathname === "/health") {
      return json(200, { status: "ok" });
    }
    if (url.pathname !== "/api/v1/deliveries" || request.method !== "POST") {
      return error(404, "not_found", "There is nothing at this address");
    }

    const body = await readJson(request);
    if (!isBooking(body)) {
      return error(
        400,
        "validation_error",
        "A delivery needs orderId, phone, address and collectCents",
      );
    }

    let result;
    try {
      result = await bookCourier(courier, body);
    } catch {
      // No answer, a slow one or an error: the courier did not book it
      return error(
        502,
        "courier_unavailable",
        "The courier could not book the delivery",
      );
    }
    if (!result.booked) {
      return error(
        422,
        "address_not_served",
        "The courier does not deliver to this address",
      );
    }
    return json(201, {
      orderId: body.orderId,
      courierBookingId: result.courierBookingId,
    });
  });
}
