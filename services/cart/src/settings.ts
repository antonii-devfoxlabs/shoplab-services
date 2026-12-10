// The shop's settings (SV-9). The shop keeps one copy for every cart,
// which anyone may change while the shop runs. A cart may also hold its
// own value for any of them, and that value wins for that cart alone.

import { freeDeliveryFromCents } from "../../../packages/pricing/src/pricing.ts";

export type ShopSettings = {
  // Delivery is free when the goods, after any discount, cost this much
  freeDeliveryFromCents: number;
  // A feature flag: the quote for the cart (SV-8) is on or off
  quoteDownload: boolean;
};

export const defaultSettings: ShopSettings = {
  freeDeliveryFromCents,
  quoteDownload: true,
};

export type SettingsChange =
  { change: Partial<ShopSettings> } | { problem: string };

// Reads a change from a request's body: only the settings above, each
// of its own type. Anything else refuses the whole change.
export function readSettingsChange(body: unknown): SettingsChange {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { problem: "Send the settings as a JSON object" };
  }
  const change: Partial<ShopSettings> = {};
  for (const [name, value] of Object.entries(body)) {
    if (name === "freeDeliveryFromCents") {
      if (!Number.isInteger(value) || (value as number) < 0) {
        return {
          problem: "freeDeliveryFromCents must be a whole number from 0",
        };
      }
      change.freeDeliveryFromCents = value as number;
    } else if (name === "quoteDownload") {
      if (typeof value !== "boolean") {
        return { problem: "quoteDownload must be true or false" };
      }
      change.quoteDownload = value;
    } else {
      return { problem: `The shop has no setting named ${name}` };
    }
  }
  return { change };
}
