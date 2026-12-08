// The cart's table on ShopLab's cart page (story SL-4 on
// /docs/requirements): one row for each line, with its quantity to
// change. The page gives the component the lines from the cart API's
// answer, and a function to call when a quantity changes.

import type { FormEvent } from "react";

export type CartTableLine = {
  itemId: number;
  productId: number;
  productName: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
};

type CartTableProps = {
  lines: CartTableLine[];
  onChangeQuantity: (itemId: number, quantity: number) => void;
};

function euros(cents: number): string {
  return `€${(cents / 100).toFixed(2)}`;
}

export function CartTable({ lines, onChangeQuantity }: CartTableProps) {
  function update(event: FormEvent<HTMLFormElement>, itemId: number) {
    event.preventDefault();
    const typed = new FormData(event.currentTarget).get("quantity");
    onChangeQuantity(itemId, Number(typed));
  }

  return (
    <table>
      <thead>
        <tr>
          <th scope="col">Product</th>
          <th scope="col">Price</th>
          <th scope="col">Quantity</th>
          <th scope="col">Total</th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <tr key={line.itemId}>
            <td>{line.productName}</td>
            <td>{euros(line.unitPriceCents)}</td>
            <td>
              <form onSubmit={(event) => update(event, line.itemId)}>
                <label>
                  Quantity of {line.productName}
                  <input
                    name="quantity"
                    type="number"
                    defaultValue={line.quantity}
                  />
                </label>
                <button type="submit">Update</button>
              </form>
            </td>
            <td data-testid={`cart-line-${line.productId}-total`}>
              {euros(line.lineTotalCents)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
