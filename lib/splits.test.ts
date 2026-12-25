import { describe, expect, it } from "vitest";
import { buildSplits, splitDefaults, toMinor } from "./splits";

describe("toMinor", () => {
  it("parses a major-unit amount into minor units", () => {
    expect(toMinor("12.34")).toBe(1234);
    expect(toMinor(" 1,234.5 ")).toBe(123450);
    expect(toMinor("0.29")).toBe(29);
  });
  it("is NaN for empty or non-numeric input", () => {
    expect(toMinor("")).toBeNaN();
    expect(toMinor("abc")).toBeNaN();
    expect(toMinor(undefined)).toBeNaN();
    expect(toMinor(null)).toBeNaN();
  });
});

describe("splitDefaults", () => {
  it("has nothing to prefill for an equal split", () => {
    expect(splitDefaults("EQUAL", ["a", "b"], 1000)).toEqual({});
  });
  it("gives everyone one share", () => {
    expect(splitDefaults("SHARES", ["a", "b"], 1000)).toEqual({
      a: "1",
      b: "1",
    });
  });
  it("spreads an exact split evenly, remainder to the first participants", () => {
    expect(splitDefaults("EXACT", ["a", "b", "c"], 1000)).toEqual({
      a: "3.34",
      b: "3.33",
      c: "3.33",
    });
  });
  it("spreads percentages to two decimals summing to 100", () => {
    const d = splitDefaults("PERCENTAGE", ["a", "b", "c"], 1000);
    expect(
      Object.values(d)
        .map(Number)
        .reduce((s, v) => s + v, 0),
    ).toBeCloseTo(100, 6);
    expect(d.a).toBe("33.34");
  });
  it("leaves fields blank without a usable total", () => {
    expect(splitDefaults("EXACT", ["a"], NaN)).toEqual({ a: "" });
    expect(splitDefaults("PERCENTAGE", ["a"], 0)).toEqual({ a: "" });
  });
});

describe("buildSplits", () => {
  it("rejects an empty participant list", () => {
    expect(buildSplits("EQUAL", [], {}, 1000)).toEqual({
      ok: false,
      error: "Select at least one participant.",
    });
  });
  it("builds an equal split from the participants alone", () => {
    expect(buildSplits("EQUAL", ["a", "b"], { a: "junk" }, 1000)).toEqual({
      ok: true,
      splits: [{ user_id: "a" }, { user_id: "b" }],
    });
  });
  it("builds exact splits in minor units when they add up", () => {
    expect(
      buildSplits("EXACT", ["a", "b"], { a: "6.66", b: "3.34" }, 1000),
    ).toEqual({
      ok: true,
      splits: [
        { user_id: "a", amount: 666 },
        { user_id: "b", amount: 334 },
      ],
    });
  });
  it("rejects exact splits that do not add up to the total", () => {
    expect(
      buildSplits("EXACT", ["a", "b"], { a: "6.66", b: "3.33" }, 1000),
    ).toEqual({
      ok: false,
      error: "Exact amounts must add up to the expense total.",
    });
  });
  it("rejects a missing, zero or non-numeric exact value", () => {
    expect(buildSplits("EXACT", ["a", "b"], { a: "10" }, 1000).ok).toBe(false);
    expect(buildSplits("EXACT", ["a", "b"], { a: "10", b: "0" }, 1000).ok).toBe(
      false,
    );
    expect(buildSplits("EXACT", ["a", "b"], { a: "x", b: "10" }, 1000)).toEqual(
      {
        ok: false,
        error: "Enter a valid amount for every participant.",
      },
    );
  });
  it("builds percentage splits that add up to 100 within rounding", () => {
    expect(
      buildSplits(
        "PERCENTAGE",
        ["a", "b", "c"],
        { a: "33.33", b: "33.33", c: "33.34" },
        1000,
      ),
    ).toEqual({
      ok: true,
      splits: [
        { user_id: "a", percentage: 33.33 },
        { user_id: "b", percentage: 33.33 },
        { user_id: "c", percentage: 33.34 },
      ],
    });
  });
  it("rejects percentages that do not add up to 100 the way the API counts", () => {
    const error = "Percentages must add up to 100%.";
    expect(
      buildSplits("PERCENTAGE", ["a", "b"], { a: "50", b: "40" }, 1000),
    ).toEqual({ ok: false, error });
    // Each value rounds to a hundredth first, so these make 99.99.
    expect(
      buildSplits(
        "PERCENTAGE",
        ["a", "b", "c"],
        { a: "33.333", b: "33.333", c: "33.334" },
        1000,
      ),
    ).toEqual({ ok: false, error });
    expect(
      buildSplits("PERCENTAGE", ["a", "b"], { a: "0.29", b: "99.71" }, 1000).ok,
    ).toBe(true);
  });
  it("rejects a zero or blank percentage", () => {
    expect(
      buildSplits("PERCENTAGE", ["a", "b"], { a: "100", b: "0" }, 1000),
    ).toEqual({
      ok: false,
      error: "Enter a valid percentage for every participant.",
    });
    expect(buildSplits("PERCENTAGE", ["a", "b"], { a: "100" }, 1000).ok).toBe(
      false,
    );
  });
  it("builds share splits from whole, positive share counts", () => {
    expect(buildSplits("SHARES", ["a", "b"], { a: "2", b: "1" }, 1000)).toEqual(
      {
        ok: true,
        splits: [
          { user_id: "a", shares: 2 },
          { user_id: "b", shares: 1 },
        ],
      },
    );
  });
  it("rejects zero, fractional or blank shares", () => {
    const error = "Give every selected person at least one share.";
    expect(buildSplits("SHARES", ["a", "b"], { a: "1", b: "0" }, 1000)).toEqual(
      { ok: false, error },
    );
    expect(
      buildSplits("SHARES", ["a", "b"], { a: "1.5", b: "1" }, 1000),
    ).toEqual({ ok: false, error });
    expect(buildSplits("SHARES", ["a", "b"], { a: "1" }, 1000)).toEqual({
      ok: false,
      error,
    });
  });
  it("needs a positive total for an exact split", () => {
    expect(buildSplits("EXACT", ["a"], { a: "0" }, 0)).toEqual({
      ok: false,
      error: "Enter an amount greater than 0.",
    });
  });
});
