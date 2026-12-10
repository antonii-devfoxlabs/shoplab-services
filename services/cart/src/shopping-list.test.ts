import { describe, expect, test } from "vitest";
import { readShoppingList } from "./shopping-list.ts";

describe("a shopping list", () => {
  test(
    "each line after the first is a product and a quantity",
    {
      tags: ["SV-7"],
    },
    () => {
      const reading = readShoppingList("productId,quantity\n11,3\n10,4\n");

      expect(reading).toEqual({
        lines: [
          { lineNumber: 2, productId: 11, quantity: 3 },
          { lineNumber: 3, productId: 10, quantity: 4 },
        ],
      });
    },
  );

  test(
    "a spreadsheet's byte order mark and \\r\\n line ends are read too",
    {
      tags: ["SV-7"],
    },
    () => {
      const reading = readShoppingList(
        "\uFEFFproductId,quantity\r\n11,3\r\n",
      );

      expect(reading).toEqual({
        lines: [{ lineNumber: 2, productId: 11, quantity: 3 }],
      });
    },
  );

  test(
    "a list without the line of column names is refused",
    {
      tags: ["SV-7"],
    },
    () => {
      expect(readShoppingList("11,3\n")).toEqual({
        problem: "The list must start with the line productId,quantity",
      });
    },
  );

  test("a list with no products is refused", { tags: ["SV-7"] }, () => {
    expect(readShoppingList("productId,quantity\n\n")).toEqual({
      problem: "The list has no products",
    });
  });

  test(
    "a line that is not two numbers is refused by its number",
    {
      tags: ["SV-7"],
    },
    () => {
      expect(
        readShoppingList("productId,quantity\n11,3\nDesk Mat,1\n"),
      ).toEqual({
        problem: "Line 3: write a product id and a quantity, as 11,2",
      });
    },
  );
});
