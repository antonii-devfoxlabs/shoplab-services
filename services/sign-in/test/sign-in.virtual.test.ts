// Virtual service tests: the sign-in service against Mailpit, a mail
// server for tests, started in a container for the run. Mailpit takes the
// email by SMTP, as a real mail provider would, and keeps it in an inbox
// its API can read. It sends nothing on.

import {
  GenericContainer,
  Wait,
  type StartedTestContainer,
} from "testcontainers";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { close, listen } from "../../../packages/http/src/http.ts";
import { mailerFor } from "../src/mailer.ts";
import { signInServer } from "../src/server.ts";

let mailpit: StartedTestContainer;
let mailpitApi = "";
let signIn: ReturnType<typeof signInServer>;
let signInUrl = "";

// The first run downloads the Mailpit image, so it may take a minute
beforeAll(async () => {
  mailpit = await new GenericContainer("axllent/mailpit:v1.34.1")
    .withExposedPorts(1025, 8025)
    .withWaitStrategy(Wait.forHttp("/readyz", 8025))
    .start();
  mailpitApi = `http://${mailpit.getHost()}:${mailpit.getMappedPort(8025)}`;
  signIn = signInServer(
    mailerFor({ host: mailpit.getHost(), port: mailpit.getMappedPort(1025) }),
  );
  signInUrl = await listen(signIn, 0);
}, 120_000);

afterAll(async () => {
  await close(signIn);
  await mailpit.stop();
});

describe(
  "the sign-in service, with a mail server",
  { tags: ["SV-6"] },
  () => {
    test("the code in the email signs the customer in", async () => {
      await fetch(`${signInUrl}/api/v1/auth/sign-in-codes`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "lucia@example.com" }),
      });

      // The service sends after it answers, so wait for the email. The
      // poll's own second was too short on a busy machine: a mail server
      // can take seconds (server.ts), so the wait is the cart's 10 (SV-10)
      await expect
        .poll(
          async () => {
            const inbox = await fetch(`${mailpitApi}/api/v1/messages`);
            return (await inbox.json()).messages_count;
          },
          { message: "the code's email reaches the inbox", timeout: 10_000 },
        )
        .toBe(1);
      const message = await fetch(`${mailpitApi}/api/v1/message/latest`);
      const email = await message.json();

      expect(email.To[0].Address).toBe("lucia@example.com");
      expect(email.Subject).toBe("Your ShopLab sign-in code");
      const code = email.Text.split("code is ")[1].slice(0, 6);
      const signedIn = await fetch(
        `${signInUrl}/api/v1/auth/sign-in-with-code`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: "lucia@example.com", code }),
        },
      );
      expect(signedIn.status).toBe(200);
    });
  },
);
