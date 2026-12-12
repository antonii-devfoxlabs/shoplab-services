// Broker tests: the orders service's publisher against a real RabbitMQ,
// started in a container for this run and thrown away after it. The test
// listens as any other service would: on a queue of its own.

import {
  RabbitMQContainer,
  type StartedRabbitMQContainer,
} from "@testcontainers/rabbitmq";
import amqplib from "amqplib";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { eventsExchange, rabbitPublisher } from "../src/events.ts";
import type { OrderPlaced } from "../src/order.ts";

let container: StartedRabbitMQContainer;

// The first run downloads the RabbitMQ image, so it may take a minute
beforeAll(async () => {
  container = await new RabbitMQContainer("rabbitmq:4.4.1-alpine").start();
}, 120_000);

afterAll(async () => {
  await container?.stop();
});

const lenasEvent: OrderPlaced = {
  type: "order.placed",
  eventId: "6f0c1d8e-3b7a-4c55-9a1e-2d4f8b9c0a11",
  orderId: 1,
  placedAt: "2026-12-12T09:30:00.000Z",
  fullName: "Lena Novak",
  deliveryMethod: "courier",
  totalCents: 2699,
  lines: [{ productId: 11, productName: "Desk Mat", quantity: 1 }],
};

describe("order events in RabbitMQ", { tags: ["SV-14"] }, () => {
  test("a queue bound to order.placed gets the event", async () => {
    const url = container.getAmqpUrl();
    const publisher = await rabbitPublisher(url);
    // A queue of the test's own: the broker names it and deletes it
    // when the connection closes
    const connection = await amqplib.connect(url);
    const channel = await connection.createChannel();
    const { queue } = await channel.assertQueue("", { exclusive: true });
    await channel.bindQueue(queue, eventsExchange, "order.placed");
    const received = new Promise<amqplib.ConsumeMessage>((resolve) => {
      void channel.consume(
        queue,
        (message) => {
          if (message !== null) resolve(message);
        },
        { noAck: true },
      );
    });

    await publisher.publish(lenasEvent);

    const message = await received;
    expect(JSON.parse(message.content.toString())).toEqual(lenasEvent);
    expect(message.properties).toMatchObject({
      contentType: "application/json",
      messageId: lenasEvent.eventId,
    });
    await connection.close();
    await publisher.close();
  });
});
