// Where the cart service keeps its carts. The service sees only this
// interface; postgres-cart-store.ts keeps the carts in Postgres, and
// memoryCartStore keeps them in memory, for the tests and for a run
// without a database.

import type { Cart } from "./cart.ts";

export type CartStore = {
  // The cart saved under this cookie token, or undefined
  load(token: string): Promise<Cart | undefined>;
  save(token: string, cart: Cart): Promise<void>;
  // A new id for a cart line, never given out before
  nextItemId(): Promise<number>;
};

// Keeps each cart as JSON text, as Postgres keeps it in a jsonb column:
// a cart that comes back is a copy, never the object that was saved
export function memoryCartStore(): CartStore {
  const carts = new Map<string, string>();
  let lastItemId = 0;
  return {
    async load(token) {
      const saved = carts.get(token);
      return saved === undefined ? undefined : JSON.parse(saved);
    },
    async save(token, cart) {
      carts.set(token, JSON.stringify(cart));
    },
    async nextItemId() {
      lastItemId += 1;
      return lastItemId;
    },
  };
}
