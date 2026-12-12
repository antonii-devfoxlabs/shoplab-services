// Where the orders service keeps its orders. The service sees only this
// interface; postgres-order-store.ts keeps them in Postgres, and
// memoryOrderStore keeps them in memory, for the tests and for a run
// without a database.

import type { NewOrder, Order } from "./order.ts";

export type OrderStore = {
  // Saves the order and hands it back with its id
  save(order: NewOrder): Promise<Order>;
};

export function memoryOrderStore(): OrderStore {
  let lastId = 0;
  return {
    async save(order) {
      lastId += 1;
      return { ...order, id: lastId };
    },
  };
}
