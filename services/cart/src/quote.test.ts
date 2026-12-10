import { PDFParse } from "pdf-parse";
import { describe, expect, test } from "vitest";
import { quoteFileName, quotePdf, type QuotedCart } from "./quote.ts";

// Omar's office order: 3 Desk Mats and 4 Cable Organizers
const officeCart: QuotedCart = {
  lines: [
    {
      productName: "Desk Mat",
      quantity: 3,
      unitPriceCents: 2200,
      lineTotalCents: 6600,
    },
    {
      productName: "Cable Organizer",
      quantity: 4,
      unitPriceCents: 999,
      lineTotalCents: 3996,
    },
  ],
  price: {
    subtotalCents: 10596,
    discountCents: 0,
    deliveryCents: 0,
    totalCents: 10596,
  },
};

const madeAt = new Date("2026-12-10T14:05:00Z");

describe("a quote", () => {
  test(
    "lists each line, the total, and when it was made",
    {
      tags: ["SV-8"],
    },
    async () => {
      const file = await quotePdf(officeCart, madeAt);

      const parser = new PDFParse({ data: file });
      const { text } = await parser.getText();
      await parser.destroy();
      expect(text).toContain("Made on 10 Dec 2026, 14:05 UTC.");
      expect(text).toContain("3 × Desk Mat, €22.00 each: €66.00");
      expect(text).toContain("4 × Cable Organizer, €9.99 each: €39.96");
      expect(text).toContain("Total: €105.96");
    },
  );

  // Only where the test chooses the moment can a whole file be compared
  test(
    "the same cart at the same moment gives the same bytes",
    {
      tags: ["SV-8"],
    },
    async () => {
      const first = await quotePdf(officeCart, madeAt);
      const second = await quotePdf(officeCart, madeAt);

      expect(Buffer.from(second).equals(Buffer.from(first))).toBe(true);
    },
  );

  test("its file name holds the day it was made", { tags: ["SV-8"] }, () => {
    expect(quoteFileName(madeAt)).toBe("shoplab-quote-2026-12-10.pdf");
  });
});
