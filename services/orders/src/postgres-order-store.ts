// The orders in Postgres, in the two tables ShopLab documents on
// /docs/database: one row per order in orders, and its lines in
// order_items. The services have no accounts yet, so there is no
// user_id, and no order is cancelled yet, so there is no cancelled_at.

import type { Pool } from "pg";
import type { OrderStore } from "./order-store.ts";

// Run once when the service starts; safe to run again
export async function createOrderTables(pool: Pool): Promise<void> {
  await pool.query(`
    create table if not exists orders (
      id serial primary key,
      status text not null,
      delivery_method text not null,
      full_name text not null,
      phone text not null,
      address_line text,
      city text,
      postcode text,
      promo_code text,
      subtotal_cents integer not null,
      discount_cents integer not null,
      delivery_cents integer not null,
      total_cents integer not null,
      placed_at timestamptz not null
    );
    create table if not exists order_items (
      id serial primary key,
      order_id integer not null references orders (id),
      product_id integer not null,
      product_name text not null,
      unit_price_cents integer not null,
      quantity integer not null
    );
  `);
}

export function postgresOrderStore(pool: Pool): OrderStore {
  return {
    async save(order) {
      // The order and its lines are saved together, or not at all
      const client = await pool.connect();
      try {
        await client.query("begin");
        const inserted = await client.query(
          `insert into orders
             (status, delivery_method, full_name, phone, address_line,
              city, postcode, promo_code, subtotal_cents, discount_cents,
              delivery_cents, total_cents, placed_at)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
           returning id`,
          [
            order.status,
            order.deliveryMethod,
            order.fullName,
            order.phone,
            order.addressLine,
            order.city,
            order.postcode,
            order.promoCode,
            order.subtotalCents,
            order.discountCents,
            order.deliveryCents,
            order.totalCents,
            order.placedAt,
          ],
        );
        const id = inserted.rows[0].id as number;
        for (const line of order.lines) {
          await client.query(
            `insert into order_items
               (order_id, product_id, product_name, unit_price_cents,
                quantity)
             values ($1, $2, $3, $4, $5)`,
            [
              id,
              line.productId,
              line.productName,
              line.unitPriceCents,
              line.quantity,
            ],
          );
        }
        await client.query("commit");
        return { ...order, id };
      } catch (problem) {
        await client.query("rollback");
        throw problem;
      } finally {
        client.release();
      }
    },
  };
}
