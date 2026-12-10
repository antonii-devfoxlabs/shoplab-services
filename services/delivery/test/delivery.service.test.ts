// Service tests: the delivery service alone, called over HTTP. A network
// stub answers in place of the courier company: each test writes the
// courier's answer itself, so it can ask for any answer it needs.

import { afterEach, describe, expect, test } from "vitest";
import {
  close,
  error,
  json,
  listen,
  serve,
  type Reply,
} from "../../../packages/http/src/http.ts";
import { deliveryServer } from "../src/server.ts";

// Omar's order: one Desk Mat and the courier, €26.99, paid on delivery
const omarsDelivery = {
  orderId: 1042,
  phone: "+380 44 123 4567",
  address: "14 Lime Street, Kyiv",
  collectCents: 2699,
};

let running: ReturnType<typeof serve>[] = [];

afterEach(async () => {
  for (const server of running) {
    await close(server);
  }
  running = [];
});

// Starts the delivery service with a stub in place of the courier. The
// stub gives every request the answer the test wrote. Returns a function
// that asks the delivery service to book Omar's delivery.
async function deliveryWith(courierAnswer: () => Promise<Reply>) {
  const courier = serve(courierAnswer);
  const delivery = deliveryServer({
    url: await listen(courier, 0),
    apiKey: "test-key",
    // 200 ms, so the slow courier's test does not wait 5 seconds
    timeLimitMs: 200,
  });
  const deliveryUrl = await listen(delivery, 0);
  running.push(delivery, courier);
  return () =>
    fetch(`${deliveryUrl}/api/v1/deliveries`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(omarsDelivery),
    });
}

describe("the delivery service, with a stub courier", () => {
  test(
    "a booked delivery gets the courier's id",
    { tags: ["SL-7"] },
    async () => {
      const bookDelivery = await deliveryWith(async () =>
        json(201, { bookingId: "BK-7Q2M9", status: "booked" }),
      );

      const response = await bookDelivery();

      expect(response.status).toBe(201);
      expect((await response.json()).courierBookingId).toBe("BK-7Q2M9");
    },
  );

  test(
    "an address the courier does not serve is refused",
    { tags: ["SV-4"] },
    async () => {
      const bookDelivery = await deliveryWith(async () =>
        error(422, "address_not_served", "We do not deliver to this address"),
      );

      const response = await bookDelivery();

      expect(response.status).toBe(422);
      expect((await response.json()).error.code).toBe("address_not_served");
    },
  );

  test(
    "a courier that does not answer in time is a 502",
    { tags: ["SV-5"] },
    async () => {
      // The stub takes the request and never answers
      const bookDelivery = await deliveryWith(() => new Promise(() => {}));

      const response = await bookDelivery();

      expect(response.status).toBe(502);
      expect((await response.json()).error.code).toBe("courier_unavailable");
    },
  );
});
