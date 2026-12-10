import { describe, expect, test } from "vitest";
import { testHooksOn } from "./test-door.ts";

describe("the test door", { tags: ["SV-11"] }, () => {
  test("is open only where TEST_HOOKS is on", () => {
    expect(testHooksOn({ TEST_HOOKS: "on" })).toBe(true);
    // Production sets nothing: the door must stay shut there
    expect(testHooksOn({})).toBe(false);
    expect(testHooksOn({ TEST_HOOKS: "off" })).toBe(false);
    expect(testHooksOn({ TEST_HOOKS: "yes" })).toBe(false);
  });
});
