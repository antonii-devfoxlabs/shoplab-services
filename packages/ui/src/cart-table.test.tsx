import { expect, test } from "vitest";
import { render } from "vitest-browser-react";
import { CartTable, type CartTableLine } from "./cart-table.tsx";

// Desk Mat at €22.00, as the cart API answers for a line of two
const deskMatLine: CartTableLine = {
  itemId: 1,
  productId: 11,
  productName: "Desk Mat",
  unitPriceCents: 2200,
  quantity: 2,
  lineTotalCents: 4400,
};

test("a line shows its total in euros", { tags: ["SL-4"] }, async () => {
  const screen = await render(
    <CartTable lines={[deskMatLine]} onChangeQuantity={() => {}} />,
  );

  await expect
    .element(screen.getByTestId("cart-line-11-total"))
    .toHaveTextContent("€44.00");
});

test("Update passes on the quantity typed", { tags: ["SL-4"] }, async () => {
  // Every call the component makes, written down
  const changes: number[][] = [];
  const screen = await render(
    <CartTable
      lines={[{ ...deskMatLine, quantity: 1, lineTotalCents: 2200 }]}
      onChangeQuantity={(itemId, quantity) => {
        changes.push([itemId, quantity]);
      }}
    />,
  );

  await screen.getByLabelText("Quantity of Desk Mat").fill("2");
  await screen.getByRole("button", { name: "Update" }).click();

  expect(changes).toEqual([[1, 2]]);
});
