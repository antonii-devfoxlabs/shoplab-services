// A shopping list (SV-7): a CSV file a customer uploads to fill the
// cart at once. Its first line names the two columns; each line after
// it is one product and how many of it.

export const listHeader = "productId,quantity";

// A line of the list, and its number in the file, for the message
export type ListLine = {
  lineNumber: number;
  productId: number;
  quantity: number;
};

export type ListReading = { lines: ListLine[] } | { problem: string };

export function readShoppingList(text: string): ListReading {
  // A spreadsheet program saves CSV with a byte order mark first, three
  // bytes no one sees, and may end its lines with \r\n
  const rows = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((row, index) => ({ row, lineNumber: index + 1 }));
  if (rows[0].row !== listHeader) {
    return { problem: `The list must start with the line ${listHeader}` };
  }
  const lines: ListLine[] = [];
  for (const { row, lineNumber } of rows.slice(1)) {
    if (row === "") {
      continue;
    }
    const cells = row.split(",");
    const productId = Number(cells[0]);
    const quantity = Number(cells[1]);
    if (
      cells.length !== 2 ||
      !Number.isInteger(productId) ||
      !Number.isInteger(quantity)
    ) {
      return {
        problem: `Line ${lineNumber}: write a product id and a quantity, as 11,2`,
      };
    }
    lines.push({ lineNumber, productId, quantity });
  }
  if (lines.length === 0) {
    return { problem: "The list has no products" };
  }
  return { lines };
}
