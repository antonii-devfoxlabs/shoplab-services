// Virtual service tests: the cart's quote mailer against Mailpit, a mail
// server for tests, started in a container for the run. Mailpit takes the
// email by SMTP, as a real mail provider would, and keeps it in an inbox
// its API can read.

import {
  GenericContainer,
  Wait,
  type StartedTestContainer,
} from "testcontainers";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { quoteMailerFor } from "../src/quote-mailer.ts";

let mailpit: StartedTestContainer;
let mailpitApi = "";

// The first run downloads the Mailpit image, so it may take a minute
beforeAll(async () => {
  mailpit = await new GenericContainer("axllent/mailpit:v1.34.1")
    .withExposedPorts(1025, 8025)
    .withWaitStrategy(Wait.forHttp("/readyz", 8025))
    .start();
  mailpitApi = `http://${mailpit.getHost()}:${mailpit.getMappedPort(8025)}`;
}, 120_000);

afterAll(async () => {
  await mailpit.stop();
});

describe("the quote mailer, with a mail server", { tags: ["SV-10"] }, () => {
  test("the email carries the quote as a PDF file", async () => {
    const sendQuote = quoteMailerFor({
      host: mailpit.getHost(),
      port: mailpit.getMappedPort(1025),
    });

    await sendQuote("kofi@example.com", {
      fileName: "shoplab-quote-2026-12-10.pdf",
      content: new TextEncoder().encode("%PDF-1.3"),
    });

    const message = await fetch(`${mailpitApi}/api/v1/message/latest`);
    const email = await message.json();
    expect(email.To[0].Address).toBe("kofi@example.com");
    expect(email.Subject).toBe("Your ShopLab quote");
    expect(email.Attachments[0].FileName).toBe(
      "shoplab-quote-2026-12-10.pdf",
    );
    expect(email.Attachments[0].ContentType).toBe("application/pdf");
  });
});
