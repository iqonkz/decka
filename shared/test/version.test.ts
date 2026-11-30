import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PHONE_MIN, phoneTooOld } from "../src";

describe("phoneTooOld (T38.G, PROTOCOL welcome.agent.phoneMin)", () => {
  it("says nothing while the phone is not older than phoneMin, whatever the PC version is", () => {
    expect(phoneTooOld("0.74.0", "0.74.0")).toBe(false); // a 0.80 PC still sends phoneMin 0.74.0
    expect(phoneTooOld("0.74.2", "0.74.0")).toBe(false);
    expect(phoneTooOld("0.80.0", "0.74.0")).toBe(false);
    expect(phoneTooOld("1.0.0", "0.74.0")).toBe(false);
  });

  it("warns about a phone below phoneMin, comparing numbers and not text", () => {
    expect(phoneTooOld("0.70.0", "0.74.0")).toBe(true);
    expect(phoneTooOld("0.73.9", "0.74.0")).toBe(true);
    expect(phoneTooOld("0.9.0", "0.10.0")).toBe(true);
    expect(phoneTooOld("v0.70.1-beta.1", "0.74.0")).toBe(true);
  });

  it("says nothing when a version is missing or unreadable", () => {
    expect(phoneTooOld(undefined, "0.74.0")).toBe(false);
    expect(phoneTooOld("0.70.0", undefined)).toBe(false);
    expect(phoneTooOld("garbage", "0.74.0")).toBe(false);
  });

  it("is the same constant as the agent's", () => {
    const rust = readFileSync(new URL("../../agent/core/src/lib.rs", import.meta.url), "utf8");
    expect(/pub const PHONE_MIN: &str = "([^"]+)";/.exec(rust)?.[1]).toBe(PHONE_MIN);
  });
});
