import pg from "pg";
import { listen } from "../../../packages/http/src/http.ts";
import { memoryPublisher, rabbitPublisher } from "./events.ts";
import { memoryOrderStore } from "./order-store.ts";
import {
  createOrderTables,
  postgresOrderStore,
} from "./postgres-order-store.ts";
import { ordersServer } from "./server.ts";

const port = Number(process.env.PORT ?? 3578);
const cartUrl = process.env.CART_URL ?? "http://localhost:3572";
const databaseUrl = process.env.DATABASE_URL;
const eventsUrl = process.env.EVENTS_URL;

// With DATABASE_URL the orders outlive a restart; without it they live
// in memory, which is enough to run the service on its own
let store = memoryOrderStore();
if (databaseUrl !== undefined) {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  await createOrderTables(pool);
  store = postgresOrderStore(pool);
}

// Without EVENTS_URL the events stay in this service's memory: nobody
// else hears them, but the order feed still does
const publisher =
  eventsUrl === undefined
    ? memoryPublisher()
    : await rabbitPublisher(eventsUrl);

const { server } = ordersServer({
  cartUrl,
  store,
  publish: publisher.publish,
});
const address = await listen(server, port);
const keptIn = databaseUrl === undefined ? "memory" : "Postgres";
const events = eventsUrl === undefined ? "memory" : "RabbitMQ";
console.log(
  `orders: listening on ${address}, cart at ${cartUrl}, ` +
    `orders kept in ${keptIn}, events to ${events}`,
);
