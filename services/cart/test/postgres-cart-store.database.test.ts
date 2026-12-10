// Database tests: the cart's Postgres store against a real Postgres,
// started in a container for this run and thrown away after it

import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from "@testcontainers/postgresql";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { Cart } from "../src/cart.ts";
import {
  createCartTables,
  postgresCartStore,
} from "../src/postgres-cart-store.ts";

let container: StartedPostgreSqlContainer;
let pool: pg.Pool;

// The first run downloads the Postgres image, so it may take a minute
beforeAll(async () => {
  container = await new PostgreSqlContainer("postgres:18-alpine").start();
  pool = new pg.Pool({ connectionString: container.getConnectionUri() });
  await createCartTables(pool);
}, 120_000);

afterAll(async () => {
  await pool?.end();
  await container?.stop();
});

const deskMatCart: Cart = {
  lines: [
    {
      itemId: 1,
      product: {
        id: 11,
        name: "Desk Mat",
        slug: "desk-mat",
        imageUrl: "/images/products/desk-mat.svg",
        unitPriceCents: 2200,
      },
      quantity: 2,
    },
  ],
  promoCode: "WELCOME10",
};

describe("the cart store in Postgres", { tags: ["SL-4"] }, () => {
  test("a cart outlives the service that saved it", async () => {
    await postgresCartStore(pool).save("token-of-ana", deskMatCart);

    // A new pool of connections, as a restarted cart service opens
    const restarted = new pg.Pool({
      connectionString: container.getConnectionUri(),
    });
    const cart = await postgresCartStore(restarted).load("token-of-ana");
    await restarted.end();

    expect(cart).toEqual(deskMatCart);
  });

  test("saving a cart again moves the time it was last saved", async () => {
    const store = postgresCartStore(pool);
    const lastSaved = async () => {
      const result = await pool.query(
        "select updated_at from carts where token = $1",
        ["token-of-omar"],
      );
      return result.rows[0].updated_at as Date;
    };

    await store.save("token-of-omar", deskMatCart);
    const first = await lastSaved();
    await store.save("token-of-omar", { ...deskMatCart, promoCode: null });
    const second = await lastSaved();

    expect(second.getTime()).toBeGreaterThan(first.getTime());
  });

  test("a token never saved has no cart", async () => {
    const cart = await postgresCartStore(pool).load("token-of-nobody");

    expect(cart).toBeUndefined();
  });

  test("item ids are whole numbers, one after another", async () => {
    const store = postgresCartStore(pool);

    const first = await store.nextItemId();
    const second = await store.nextItemId();

    expect(second).toBe(first + 1);
  });
});
