import pg from "pg";
import { listen } from "../../../packages/http/src/http.ts";
import { memoryCartStore } from "./cart-store.ts";
import {
  createCartTables,
  postgresCartStore,
} from "./postgres-cart-store.ts";
import { cartServer } from "./server.ts";

const port = Number(process.env.PORT ?? 3572);
const catalogueUrl = process.env.CATALOGUE_URL ?? "http://localhost:3571";
const databaseUrl = process.env.DATABASE_URL;

// With DATABASE_URL the carts outlive a restart; without it they live
// in memory, which is enough to run the cart on its own
let store = memoryCartStore();
if (databaseUrl !== undefined) {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  await createCartTables(pool);
  store = postgresCartStore(pool);
}

const address = await listen(cartServer(catalogueUrl, store), port);
const keptIn = databaseUrl === undefined ? "memory" : "Postgres";
console.log(
  `cart: listening on ${address}, catalogue at ${catalogueUrl}, ` +
    `carts kept in ${keptIn}`,
);
