// How the orders service tells the rest of the shop that something
// happened: it publishes an event to RabbitMQ, a message broker. A
// broker takes each message and hands a copy to every queue that asked
// for messages of its kind; each listening service reads its own queue.

import amqplib from "amqplib";
import type { OrderPlaced } from "./order.ts";

// Every event of the shop goes to this exchange. Its type, topic, sends
// a message to each queue bound with a matching routing key, such as
// order.placed.
export const eventsExchange = "shoplab.events";

export type Publish = (event: OrderPlaced) => Promise<void>;

export type EventPublisher = { publish: Publish; close(): Promise<void> };

// Connects to RabbitMQ and declares the exchange. A confirm channel
// lets publish() wait until the broker has taken the message.
export async function rabbitPublisher(url: string): Promise<EventPublisher> {
  const connection = await amqplib.connect(url);
  const channel = await connection.createConfirmChannel();
  await channel.assertExchange(eventsExchange, "topic", { durable: true });
  return {
    async publish(event) {
      channel.publish(
        eventsExchange,
        event.type,
        Buffer.from(JSON.stringify(event)),
        {
          contentType: "application/json",
          messageId: event.eventId,
          // The broker keeps the message on disk until a queue's
          // listener has taken it
          persistent: true,
        },
      );
      await channel.waitForConfirms();
    },
    async close() {
      await channel.close();
      await connection.close();
    },
  };
}

// Keeps every event in a list, for the tests and for a run with no
// broker
export function memoryPublisher(): EventPublisher & {
  published: OrderPlaced[];
} {
  const published: OrderPlaced[] = [];
  return {
    published,
    async publish(event) {
      published.push(event);
    },
    async close() {},
  };
}
