// Database tests: the orders' Postgres store against a real Postgres,
// started in a container for this run and thrown away after it

import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from "@testcontainers/postgresql";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { NewOrder } from "../src/order.ts";
import {
  createOrderTables,
  postgresOrderStore,
} from "../src/postgres-order-store.ts";

let container: StartedPostgreSqlContainer;
let pool: pg.Pool;

// The first run downloads the Postgres image, so it may take a minute
beforeAll(async () => {
  container = await new PostgreSqlContainer("postgres:18-alpine").start();
  pool = new pg.Pool({ connectionString: container.getConnectionUri() });
  await createOrderTables(pool);
}, 120_000);

afterAll(async () => {
  await pool?.end();
  await container?.stop();
});

const lenasOrder: NewOrder = {
  status: "processing",
  deliveryMethod: "pickup",
  fullName: "Lena Novak",
  phone: "+380 44 123 4567",
  addressLine: null,
  city: null,
  postcode: null,
  promoCode: null,
  subtotalCents: 4400,
  discountCents: 0,
  deliveryCents: 249,
  totalCents: 4649,
  placedAt: new Date("2026-12-12T09:30:00.000Z"),
  lines: [
    {
      productId: 11,
      productName: "Desk Mat",
      unitPriceCents: 2200,
      quantity: 2,
    },
  ],
};

describe("the order store in Postgres", { tags: ["SV-14"] }, () => {
  test("an order is one row, its lines rows of order_items", async () => {
    const saved = await postgresOrderStore(pool).save(lenasOrder);

    const order = await pool.query(
      `select status, delivery_method, total_cents, address_line, placed_at
       from orders where id = $1`,
      [saved.id],
    );
    expect(order.rows).toEqual([
      {
        status: "processing",
        delivery_method: "pickup",
        total_cents: 4649,
        address_line: null,
        placed_at: lenasOrder.placedAt,
      },
    ]);
    const items = await pool.query(
      `select product_name, unit_price_cents, quantity
       from order_items where order_id = $1`,
      [saved.id],
    );
    expect(items.rows).toEqual([
      { product_name: "Desk Mat", unit_price_cents: 2200, quantity: 2 },
    ]);
  });

  test("a line that cannot be saved leaves no order behind", async () => {
    const before = await pool.query("select count(*) from orders");
    const broken = {
      ...lenasOrder,
      lines: [{ ...lenasOrder.lines[0], quantity: Number.NaN }],
    };

    await expect(postgresOrderStore(pool).save(broken)).rejects.toThrow();

    const after = await pool.query("select count(*) from orders");
    expect(after.rows[0].count).toBe(before.rows[0].count);
  });
});
