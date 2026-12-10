// The carts in Postgres: one row per cart, the cart itself as jsonb with
// the time it was last saved, and a sequence that gives out the ids of
// cart lines

import type { Pool } from "pg";
import type { CartStore } from "./cart-store.ts";

// Run once when the service starts; safe to run again
export async function createCartTables(pool: Pool): Promise<void> {
  await pool.query(`
    create table if not exists carts (
      token text primary key,
      cart jsonb not null,
      -- When the cart was last saved. Nothing deletes a cart, so test
      -- runs leave theirs behind; a sweep removes the carts nobody has
      -- saved for a while by this time (README, "Old carts")
      updated_at timestamptz not null default now()
    );
    create sequence if not exists cart_item_ids;
  `);
}

export function postgresCartStore(pool: Pool): CartStore {
  return {
    async load(token) {
      const result = await pool.query(
        "select cart from carts where token = $1",
        [token],
      );
      return result.rows[0]?.cart;
    },
    async save(token, cart) {
      await pool.query(
        `insert into carts (token, cart) values ($1, $2)
         on conflict (token) do update
         set cart = excluded.cart, updated_at = now()`,
        [token, JSON.stringify(cart)],
      );
    },
    async nextItemId() {
      const result = await pool.query(
        "select nextval('cart_item_ids') as id",
      );
      // nextval gives a bigint, and the pg driver turns a bigint into a
      // string, since a JavaScript number cannot hold every bigint
      return Number(result.rows[0].id);
    },
  };
}
