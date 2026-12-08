// The memory store stands in for Postgres in the tests above it, so it
// must keep the promises the Postgres store keeps
// (postgres-cart-store.database.test.ts)

import { describe, expect, test } from "vitest";
import { memoryCartStore } from "./cart-store.ts";

describe("the cart store in memory", { tags: ["SL-4"] }, () => {
  test("a token never saved has no cart", async () => {
    expect(await memoryCartStore().load("token-of-nobody")).toBeUndefined();
  });

  test("item ids are whole numbers, one after another", async () => {
    const store = memoryCartStore();

    const first = await store.nextItemId();
    const second = await store.nextItemId();

    expect(second).toBe(first + 1);
  });
});
