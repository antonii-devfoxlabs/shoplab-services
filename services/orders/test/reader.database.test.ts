// Database tests: the role test suites read with (SV-15), made by
// postgres/reader.sql as compose makes it, in a real Postgres started
// in a container for this run

import { fileURLToPath } from "node:url";
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from "@testcontainers/postgresql";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createOrderTables } from "../src/postgres-order-store.ts";

const readerFile = fileURLToPath(
  new URL("../../../postgres/reader.sql", import.meta.url),
);

let container: StartedPostgreSqlContainer;
let shop: pg.Pool;
let reader: pg.Pool;

// The first run downloads the Postgres image, so it may take a minute
beforeAll(async () => {
  container = await new PostgreSqlContainer("postgres:18-alpine")
    .withUsername("shoplab")
    .withPassword("shoplab")
    .withDatabase("shoplab")
    .withCopyFilesToContainer([
      {
        source: readerFile,
        target: "/docker-entrypoint-initdb.d/reader.sql",
      },
    ])
    .start();
  // The orders service makes its tables as shoplab, after reader.sql ran
  shop = new pg.Pool({ connectionString: container.getConnectionUri() });
  await createOrderTables(shop);
  await shop.query(
    `insert into orders
       (status, delivery_method, full_name, phone, subtotal_cents,
        discount_cents, delivery_cents, total_cents, placed_at)
     values ('processing', 'pickup', 'Lena Novak', '+380 44 123 4567',
             2200, 0, 249, 2449, now())`,
  );
  const readerUrl = new URL(container.getConnectionUri());
  readerUrl.username = "shoplab_reader";
  readerUrl.password = "shoplab_reader";
  reader = new pg.Pool({ connectionString: readerUrl.toString() });
}, 120_000);

afterAll(async () => {
  await reader?.end();
  await shop?.end();
  await container?.stop();
});

describe("the reader for test suites", { tags: ["SV-15"] }, () => {
  test("reads a table a service made after it", async () => {
    const orders = await reader.query(
      "select full_name, total_cents from orders",
    );

    expect(orders.rows).toEqual([
      { full_name: "Lena Novak", total_cents: 2449 },
    ]);
  });

  test("changes nothing: a delete is refused", async () => {
    await expect(reader.query("delete from orders")).rejects.toThrow(
      "permission denied for table orders",
    );

    const left = await shop.query("select count(*) from orders");
    expect(left.rows[0].count).toBe("1");
  });
});
