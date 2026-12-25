// Shared-expense splits: the one place that knows how a split mode turns
// what participants typed into the payload the API accepts, and when it is
// wrong. Pure, so every form (quick add, group composer, expense editor)
// calls it and keeps only its fields. settlr-web/lib/splits.ts and
// settlr-mobile/src/splits.ts are the same file; change both together.

export const SPLIT_MODES = ["EQUAL", "EXACT", "PERCENTAGE", "SHARES"] as const;
export type SplitMode = (typeof SPLIT_MODES)[number];

/** One participant's share as the API takes it: amounts in minor units. */
export type SplitPayload = {
  user_id: string;
  amount?: number;
  percentage?: number;
  shares?: number;
};

export type SplitResult =
  { ok: true; splits: SplitPayload[] } | { ok: false; error: string };

/** Values as typed, keyed by participant id. Missing or blank is invalid. */
export type SplitValues = Record<string, string | undefined>;

export const isSplitMode = (mode: unknown): mode is SplitMode =>
  (SPLIT_MODES as readonly unknown[]).includes(mode);

/** The split mode of an expense from the API, which may carry an unknown value. */
export const asSplitMode = (mode: unknown): SplitMode =>
  isSplitMode(mode) ? mode : "EQUAL";

/** A typed number ("1,234.50"), or NaN when blank or not a number. */
function typedNumber(raw: string | null | undefined): number {
  const cleaned = (raw ?? "").replace(/,/g, "").trim();
  return cleaned ? Number(cleaned) : NaN;
}

/**
 * A typed major-unit amount ("1,234.50") as minor units (123450).
 * NaN when blank or not a number, so callers cannot mistake it for zero.
 */
export function toMinor(raw: string | null | undefined): number {
  const n = typedNumber(raw);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}

/** `total` hundredths spread over the participants, remainder to the first. */
function spreadEvenly(total: number, participants: string[]) {
  const base = Math.floor(total / participants.length);
  const remainder = total - base * participants.length;
  return Object.fromEntries(
    participants.map((id, index) => [
      id,
      ((base + (index < remainder ? 1 : 0)) / 100).toFixed(2),
    ]),
  );
}

/** Values to prefill when the mode or the participants change. */
export function splitDefaults(
  mode: SplitMode,
  participants: string[],
  totalMinor: number,
): Record<string, string> {
  if (mode === "EQUAL") return {};
  if (mode === "SHARES")
    return Object.fromEntries(participants.map((id) => [id, "1"]));
  if (!participants.length || !Number.isFinite(totalMinor) || totalMinor <= 0)
    return Object.fromEntries(participants.map((id) => [id, ""]));
  return spreadEvenly(mode === "EXACT" ? totalMinor : 10000, participants);
}

/** The splits payload for an expense, or the first thing wrong with it. */
export function buildSplits(
  mode: SplitMode,
  participants: string[],
  values: SplitValues,
  totalMinor: number,
): SplitResult {
  if (!participants.length)
    return { ok: false, error: "Select at least one participant." };
  if (mode === "EQUAL")
    return { ok: true, splits: participants.map((user_id) => ({ user_id })) };
  if (mode === "EXACT") {
    if (!Number.isFinite(totalMinor) || totalMinor <= 0)
      return { ok: false, error: "Enter an amount greater than 0." };
    const amounts = participants.map((id) => toMinor(values[id]));
    if (amounts.some((a) => !Number.isFinite(a) || a <= 0))
      return {
        ok: false,
        error: "Enter a valid amount for every participant.",
      };
    if (amounts.reduce((sum, a) => sum + a, 0) !== totalMinor)
      return {
        ok: false,
        error: "Exact amounts must add up to the expense total.",
      };
    return {
      ok: true,
      splits: participants.map((user_id, i) => ({
        user_id,
        amount: amounts[i],
      })),
    };
  }
  if (mode === "PERCENTAGE") {
    const percentages = participants.map((id) => typedNumber(values[id]));
    if (percentages.some((p) => !Number.isFinite(p) || p <= 0))
      return {
        ok: false,
        error: "Enter a valid percentage for every participant.",
      };
    // The API rounds each percentage to a hundredth and wants exactly 100.
    const hundredths = percentages.map((p) => Math.round(p * 100));
    if (hundredths.reduce((sum, p) => sum + p, 0) !== 10000)
      return { ok: false, error: "Percentages must add up to 100%." };
    return {
      ok: true,
      splits: participants.map((user_id, i) => ({
        user_id,
        percentage: percentages[i],
      })),
    };
  }
  const shares = participants.map((id) => typedNumber(values[id]));
  if (shares.some((s) => !Number.isInteger(s) || s < 1))
    return {
      ok: false,
      error: "Give every selected person at least one share.",
    };
  return {
    ok: true,
    splits: participants.map((user_id, i) => ({ user_id, shares: shares[i] })),
  };
}
