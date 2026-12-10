// Virtual service tests: the delivery service against a virtual service of
// the courier company. WireMock, started in a container for the run, plays
// the courier from the files in virtual-services/courier: it answers only
// a booking in the form docs/courier-api.md gives. docker compose plays the
// courier from the same files.

import { fileURLToPath } from "node:url";
import {
  GenericContainer,
  Wait,
  type StartedTestContainer,
} from "testcontainers";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { close, listen, serve } from "../../../packages/http/src/http.ts";
import { deliveryServer } from "../src/server.ts";

const courierFiles = fileURLToPath(
  new URL("../../../virtual-services/courier", import.meta.url),
);

let container: StartedTestContainer;
let delivery: ReturnType<typeof serve>;
let deliveryUrl = "";

// The first run downloads the WireMock image, so it may take a minute
beforeAll(async () => {
  container = await new GenericContainer("wiremock/wiremock:3.13.2")
    .withCopyDirectoriesToContainer([
      { source: courierFiles, target: "/courier" },
    ])
    .withCommand(["--root-dir", "/courier"])
    .withExposedPorts(8080)
    .withWaitStrategy(Wait.forHttp("/__admin/health", 8080))
    .start();
  const courierPort = container.getMappedPort(8080);
  delivery = deliveryServer({
    url: `http://${container.getHost()}:${courierPort}`,
    apiKey: "test-key",
    timeLimitMs: 5_000,
  });
  deliveryUrl = await listen(delivery, 0);
}, 120_000);

afterAll(async () => {
  if (delivery !== undefined) {
    await close(delivery);
  }
  await container?.stop();
});

function bookDelivery(address: string) {
  return fetch(`${deliveryUrl}/api/v1/deliveries`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      orderId: 1042,
      phone: "+380 44 123 4567",
      address,
      collectCents: 2699,
    }),
  });
}

describe("the delivery service, with the courier's virtual service", () => {
  test(
    "a booking in the courier's form gets the courier's id",
    { tags: ["SL-7"] },
    async () => {
      const response = await bookDelivery("14 Lime Street, Kyiv");

      expect(response.status).toBe(201);
      expect((await response.json()).courierBookingId).toBe("BK-7Q2M9");
    },
  );

  test(
    "the courier's test address in Nowhere is refused",
    { tags: ["SV-4"] },
    async () => {
      const response = await bookDelivery("1 Main Street, Nowhere");

      expect(response.status).toBe(422);
      expect((await response.json()).error.code).toBe("address_not_served");
    },
  );
});
