import { describe, expect, test } from "vitest";
import { cartTurns } from "./cart-turns.ts";

const later = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

describe("cart turns", () => {
  test("a second request for a cart starts after the first", async () => {
    const turns = cartTurns();
    const events: string[] = [];

    await Promise.all([
      turns.take("cart-a", async () => {
        events.push("first starts");
        await later(10);
        events.push("first ends");
      }),
      turns.take("cart-a", async () => {
        events.push("second starts");
      }),
    ]);

    expect(events).toEqual(["first starts", "first ends", "second starts"]);
  });

  test("requests for two carts do not wait for each other", async () => {
    const turns = cartTurns();
    const events: string[] = [];

    await Promise.all([
      turns.take("cart-a", async () => {
        await later(10);
        events.push("cart a");
      }),
      turns.take("cart-b", async () => {
        events.push("cart b");
      }),
    ]);

    expect(events).toEqual(["cart b", "cart a"]);
  });

  test("a failed request still lets the next one run", async () => {
    const turns = cartTurns();

    const failed = turns.take("cart-a", async () => {
      throw new Error("the catalogue answered 500");
    });
    const next = turns.take("cart-a", async () => "saved");

    await expect(failed).rejects.toThrow("the catalogue answered 500");
    await expect(next).resolves.toBe("saved");
  });
});
