import { describe, expect, it } from "vitest";
import { participantAmount } from "../lib/splits";

describe("participantAmount", () => {
  const ids = ["a", "b", "c"];

  it("is unknown without splits", () => {
    expect(participantAmount({ amount: 900, split_mode: "EQUAL" }, "a")).toBe(
      null,
    );
    expect(
      participantAmount({ amount: 900, split_mode: "EQUAL", splits: [] }, "a"),
    ).toBe(null);
  });

  it("is 0 for someone who is not a participant", () => {
    expect(
      participantAmount(
        { amount: 900, split_mode: "EQUAL", splits: [{ user_id: "a" }] },
        "z",
      ),
    ).toBe(0);
  });

  it("divides EQUAL (and unknown modes) by the participant count", () => {
    const splits = ids.map((user_id) => ({ user_id }));
    expect(
      participantAmount({ amount: 1000, split_mode: "EQUAL", splits }, "b"),
    ).toBe(333);
    expect(
      participantAmount({ amount: 1000, split_mode: "WEIRD", splits }, "b"),
    ).toBe(333);
  });

  it("takes the EXACT amount as given", () => {
    const splits = [
      { user_id: "a", amount: 700 },
      { user_id: "b", amount: 300 },
    ];
    expect(
      participantAmount({ amount: 1000, split_mode: "EXACT", splits }, "b"),
    ).toBe(300);
    expect(
      participantAmount(
        { amount: 1000, split_mode: "EXACT", splits: [{ user_id: "a" }] },
        "a",
      ),
    ).toBe(null);
  });

  it("applies a PERCENTAGE to the total, rounded to the cent", () => {
    const splits = [
      { user_id: "a", percentage: 33.33 },
      { user_id: "b", percentage: 66.67 },
    ];
    expect(
      participantAmount(
        { amount: 1000, split_mode: "PERCENTAGE", splits },
        "a",
      ),
    ).toBe(333);
    expect(
      participantAmount(
        { amount: 1000, split_mode: "PERCENTAGE", splits },
        "b",
      ),
    ).toBe(667);
    expect(
      participantAmount(
        { amount: 1000, split_mode: "PERCENTAGE", splits: [{ user_id: "a" }] },
        "a",
      ),
    ).toBe(null);
  });

  it("weights SHARES against the total shares", () => {
    const splits = [
      { user_id: "a", shares: 1 },
      { user_id: "b", shares: 2 },
    ];
    expect(
      participantAmount({ amount: 900, split_mode: "SHARES", splits }, "a"),
    ).toBe(300);
    expect(
      participantAmount({ amount: 900, split_mode: "SHARES", splits }, "b"),
    ).toBe(600);
    expect(
      participantAmount(
        {
          amount: 900,
          split_mode: "SHARES",
          splits: [{ user_id: "a", shares: 0 }],
        },
        "a",
      ),
    ).toBe(null);
  });
});
