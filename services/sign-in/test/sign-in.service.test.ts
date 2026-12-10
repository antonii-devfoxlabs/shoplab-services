// Service tests: the sign-in service alone, called over HTTP. A stub
// takes the mail server's place: it keeps each code the service sends,
// so the test can read it without any inbox.

import { afterEach, describe, expect, test } from "vitest";
import { close, listen } from "../../../packages/http/src/http.ts";
import { signInServer } from "../src/server.ts";

const lucia = "lucia@example.com";

let running: ReturnType<typeof signInServer> | undefined;

afterEach(async () => {
  if (running !== undefined) {
    await close(running);
    running = undefined;
  }
});

// Starts the sign-in service with a stub mailer. Returns its address and
// the codes it has sent, newest last.
async function signInWithStubMailer() {
  const sentCodes: { email: string; code: string }[] = [];
  running = signInServer(async (email, code) => {
    sentCodes.push({ email, code });
  });
  const url = await listen(running, 0);
  const post = (path: string, body: unknown) =>
    fetch(`${url}/api/v1/auth/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  return { post, sentCodes };
}

describe("the sign-in service", { tags: ["SV-6"] }, () => {
  test("the code it sends signs the customer in", async () => {
    const { post, sentCodes } = await signInWithStubMailer();

    const sent = await post("sign-in-codes", { email: lucia });
    expect(sent.status).toBe(202);
    const [{ code }] = sentCodes;
    const signIn = await post("sign-in-with-code", { email: lucia, code });

    expect(signIn.status).toBe(200);
    expect(await signIn.json()).toEqual({ email: lucia, signedIn: true });
  });

  test("a wrong code is a 401", async () => {
    const { post } = await signInWithStubMailer();
    await post("sign-in-codes", { email: lucia });

    // A code that cannot be the one sent: codes are six digits
    const signIn = await post("sign-in-with-code", {
      email: lucia,
      code: "abcdef",
    });

    expect(signIn.status).toBe(401);
    expect((await signIn.json()).error.code).toBe("code_not_valid");
  });

  test("a request without an email is a 400", async () => {
    const { post } = await signInWithStubMailer();

    const sent = await post("sign-in-codes", {});

    expect(sent.status).toBe(400);
  });
});
