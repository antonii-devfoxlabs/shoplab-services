// The sign-in service: a customer signs in with a code sent to their
// email (SV-6), instead of a password. The gateway passes it every
// request under /api/v1/auth/.

import {
  error,
  json,
  readJson,
  serve,
} from "../../../packages/http/src/http.ts";
import { SignInCodes } from "./codes.ts";
import type { SendCode } from "./mailer.ts";

function textField(body: unknown, name: string): string | undefined {
  const value = (body as Record<string, unknown> | undefined)?.[name];
  return typeof value === "string" ? value : undefined;
}

export function signInServer(
  sendCode: SendCode,
  codes = new SignInCodes(),
  now = () => Date.now(),
) {
  return serve(async (request) => {
    const url = new URL(request.url ?? "/", "http://sign-in");
    if (url.pathname === "/health") {
      return json(200, { status: "ok" });
    }
    if (request.method !== "POST") {
      return error(404, "not_found", "There is nothing at this address");
    }

    if (url.pathname === "/api/v1/auth/sign-in-codes") {
      const email = textField(await readJson(request), "email");
      if (email === undefined || !email.includes("@")) {
        return error(400, "validation_error", "Give the email to send to");
      }
      const code = codes.issue(email, now());
      // Answer first, send after: a mail server can take seconds, and the
      // customer is waiting on the page. So the email may reach the inbox
      // a moment after this answer.
      sendCode(email, code).catch((problem: unknown) => {
        console.error(`sign-in: no code sent to ${email}`, problem);
      });
      return json(202, { message: `We sent a sign-in code to ${email}` });
    }

    if (url.pathname === "/api/v1/auth/sign-in-with-code") {
      const body = await readJson(request);
      const email = textField(body, "email");
      const code = textField(body, "code");
      if (email === undefined || code === undefined) {
        return error(400, "validation_error", "Give the email and the code");
      }
      if (!codes.use(email, code, now())) {
        return error(
          401,
          "code_not_valid",
          "This code is wrong or has expired",
        );
      }
      return json(200, { email, signedIn: true });
    }

    return error(404, "not_found", "There is nothing at this address");
  });
}
