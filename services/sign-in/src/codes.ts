// Sign-in codes (SV-6): six digits, sent to the customer's email. A code
// works once, for 10 minutes, and a new code replaces the one before it.
// Codes are kept in memory: a restart forgets them, and the customer asks
// for a new one.

import { randomInt } from "node:crypto";

const lifetimeMs = 10 * 60 * 1000;

type IssuedCode = { code: string; expiresAt: number };

export class SignInCodes {
  private readonly issued = new Map<string, IssuedCode>();

  // `now` is an input, so that a test can choose the moment (lesson 2.4.5)
  issue(email: string, now: number): string {
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    this.issued.set(email.toLowerCase(), {
      code,
      expiresAt: now + lifetimeMs,
    });
    return code;
  }

  // True for the right code before it expires. The code is then used up.
  use(email: string, code: string, now: number): boolean {
    const key = email.toLowerCase();
    const issuedCode = this.issued.get(key);
    if (
      issuedCode === undefined ||
      issuedCode.code !== code ||
      now >= issuedCode.expiresAt
    ) {
      return false;
    }
    this.issued.delete(key);
    return true;
  }
}
