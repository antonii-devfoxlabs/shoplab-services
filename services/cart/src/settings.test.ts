import { describe, expect, test } from "vitest";
import { readSettingsChange } from "./settings.ts";

describe("a change to the shop's settings", () => {
  test("takes each setting of its own type", { tags: ["SV-9"] }, () => {
    const reading = readSettingsChange({
      freeDeliveryFromCents: 2000,
      quoteDownload: false,
    });

    expect(reading).toEqual({
      change: { freeDeliveryFromCents: 2000, quoteDownload: false },
    });
  });

  test("refuses anything else, whole", { tags: ["SV-9"] }, () => {
    const refusals = [
      [[], "Send the settings as a JSON object"],
      [null, "Send the settings as a JSON object"],
      [
        { freeDeliveryFromCents: 19.99 },
        "freeDeliveryFromCents must be a whole number from 0",
      ],
      [
        { freeDeliveryFromCents: -1 },
        "freeDeliveryFromCents must be a whole number from 0",
      ],
      [{ quoteDownload: "no" }, "quoteDownload must be true or false"],
      [{ currency: "USD" }, "The shop has no setting named currency"],
    ];

    for (const [body, problem] of refusals) {
      expect(readSettingsChange(body)).toEqual({ problem });
    }
  });
});
