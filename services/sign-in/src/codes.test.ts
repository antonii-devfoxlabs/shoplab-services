import { describe, expect, test } from "vitest";
import { SignInCodes } from "./codes.ts";

const lucia = "lucia@example.com";
const nineOClock = Date.parse("2026-12-10T09:00:00Z");
const minutes = (count: number) => count * 60 * 1000;

describe("sign-in codes", { tags: ["SV-6"] }, () => {
  test("a code is six digits", () => {
    const code = new SignInCodes().issue(lucia, nineOClock);

    expect(code).toMatch(/^\d{6}$/);
  });

  test("a code works once", () => {
    const codes = new SignInCodes();
    const code = codes.issue(lucia, nineOClock);

    expect(codes.use(lucia, code, nineOClock)).toBe(true);
    expect(codes.use(lucia, code, nineOClock)).toBe(false);
  });

  test("a code works to the last second of its 10 minutes", () => {
    const codes = new SignInCodes();
    const code = codes.issue(lucia, nineOClock);

    expect(codes.use(lucia, code, nineOClock + minutes(10) - 1000)).toBe(
      true,
    );
  });

  test("a code is refused after 10 minutes", () => {
    const codes = new SignInCodes();
    const code = codes.issue(lucia, nineOClock);

    expect(codes.use(lucia, code, nineOClock + minutes(10))).toBe(false);
  });

  test("a new code replaces the one before it", () => {
    const codes = new SignInCodes();
    const firstCode = codes.issue(lucia, nineOClock);
    const secondCode = codes.issue(lucia, nineOClock);

    // Both may be the same six digits, once in a million issues
    if (firstCode !== secondCode) {
      expect(codes.use(lucia, firstCode, nineOClock)).toBe(false);
    }
    expect(codes.use(lucia, secondCode, nineOClock)).toBe(true);
  });

  test("the email's case does not matter", () => {
    const codes = new SignInCodes();
    const code = codes.issue("Lucia@Example.com", nineOClock);

    expect(codes.use(lucia, code, nineOClock)).toBe(true);
  });
});
