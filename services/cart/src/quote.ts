// A quote (SV-8): the cart as a PDF file a customer downloads and
// shows to whoever approves the purchase. It says when it was made, so
// two quotes of the same cart differ unless they were made at the same
// moment.

import PDFDocument from "pdfkit";
import type { Price } from "../../../packages/pricing/src/pricing.ts";

export type QuoteLine = {
  productName: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
};

export type QuotedCart = { lines: QuoteLine[]; price: Price };

function euros(cents: number): string {
  return `€${(cents / 100).toFixed(2)}`;
}

// "10 Dec 2026, 14:05 UTC"
function moment(now: Date): string {
  const text = now.toLocaleString("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${text} UTC`;
}

// The name the browser saves the file under: shoplab-quote-2026-12-10.pdf
export function quoteFileName(now: Date): string {
  return `shoplab-quote-${now.toISOString().slice(0, 10)}.pdf`;
}

export function quotePdf(cart: QuotedCart, now: Date): Promise<Uint8Array> {
  // The file's own record of when it was made is the same moment, so
  // the same cart at the same moment always gives the same bytes
  const document = new PDFDocument({
    size: "A4",
    info: { Title: "ShopLab quote", CreationDate: now },
  });
  const chunks: Buffer[] = [];
  document.on("data", (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<Uint8Array>((resolve) => {
    document.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
  });

  document.fontSize(20).text("ShopLab quote");
  document.fontSize(11).moveDown();
  document.text(`Made on ${moment(now)}. Prices hold for 7 days.`);
  document.moveDown();
  for (const line of cart.lines) {
    document.text(
      `${line.quantity} × ${line.productName}, ` +
        `${euros(line.unitPriceCents)} each: ${euros(line.lineTotalCents)}`,
    );
  }
  document.moveDown();
  document.text(`Subtotal: ${euros(cart.price.subtotalCents)}`);
  if (cart.price.discountCents > 0) {
    document.text(`Discount: −${euros(cart.price.discountCents)}`);
  }
  document.text(`Delivery by courier: ${euros(cart.price.deliveryCents)}`);
  document.fontSize(14).text(`Total: ${euros(cart.price.totalCents)}`);
  document.end();
  return finished;
}
