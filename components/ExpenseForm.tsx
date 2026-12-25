"use client";
import { type Dispatch, type SetStateAction, useState } from "react";
import { errorMessage } from "../lib/errors";
import {
  type SplitMode,
  type SplitPayload,
  buildSplits,
  toMinor,
} from "../lib/splits";
import { type Category, type Member, labelize, todayISO } from "../lib/types";
import { type Account, CURRENCIES } from "../lib/wallet";
import s from "./ExpenseForm.module.css";
import {
  AmountInput,
  Avatar,
  Button,
  Chip,
  ChipRow,
  Field,
  FieldRow,
  FormActions,
  Grid,
  Input,
  Segmented,
  Select,
  Stack,
  Textarea,
} from "./ui";
import { AccountSelect } from "./wallet/AccountSelect";

// The one shared-expense form behind the quick-add sheet, the group
// composer and the expense editor. `useExpenseDraft` owns the state and
// turns it into the request body; `ExpenseFields` lays out the controls.
// The call site owns the Sheet, the URL and the request itself.

export const SPLIT_MODE_OPTIONS: { id: SplitMode; label: string }[] = [
  { id: "EQUAL", label: "Equal" },
  { id: "EXACT", label: "Exact" },
  { id: "PERCENTAGE", label: "Percentage" },
  { id: "SHARES", label: "Shares" },
];

/** What the per-participant inputs ask for in each split mode. */
export const splitUnit = (mode: SplitMode, currency: string) =>
  mode === "EXACT" ? currency : mode === "PERCENTAGE" ? "%" : "shares";

/** The per-participant values of saved splits, as the inputs show them. */
export function splitValues(
  mode: SplitMode,
  splits: SplitPayload[],
): Record<string, string> {
  const text = (n: number | undefined) => (n == null ? "" : String(n));
  return Object.fromEntries(
    splits.map((split) => [
      split.user_id,
      mode === "EXACT"
        ? String((split.amount || 0) / 100)
        : mode === "PERCENTAGE"
          ? text(split.percentage)
          : mode === "SHARES"
            ? text(split.shares)
            : "",
    ]),
  );
}

export type ExpenseDraftInit = {
  /** The signed-in user: only they may link a wallet account. */
  userId: string;
  /**
   * `edit` keeps the API's PATCH semantics: "" clears the category, null
   * unlinks the account and an expense without splits saves `splits: []`.
   */
  intent?: "create" | "edit";
  description?: string;
  /** Major units as typed, e.g. "12.50". */
  amount?: string;
  currency: string;
  paidBy: string;
  expenseDate?: string;
  category?: string;
  notes?: string;
  payerAccount?: string;
  mode?: SplitMode;
  participants?: string[];
  values?: Record<string, string>;
};

export type ExpenseRequestBody = {
  description: string;
  amount: number;
  currency: string;
  paid_by: string;
  category_id?: string;
  notes?: string;
  expense_date: string;
  split_mode: SplitMode;
  splits: SplitPayload[];
  payer_account_id?: string | null;
};

export type ExpenseBodyResult =
  { ok: true; body: ExpenseRequestBody } | { ok: false; error: string };

export const INCOMPLETE_EXPENSE = "Enter a description and an amount.";

export function useExpenseDraft(init: ExpenseDraftInit) {
  const intent = init.intent ?? "create";
  const [description, setDescription] = useState(init.description ?? "");
  const [amount, setAmount] = useState(init.amount ?? "");
  const [currency, setCurrency] = useState(init.currency);
  const [paidBy, setPaidBy] = useState(init.paidBy);
  const [expenseDate, setExpenseDate] = useState(
    init.expenseDate || todayISO(),
  );
  const [category, setCategory] = useState(init.category ?? "");
  const [notes, setNotes] = useState(init.notes ?? "");
  const [payerAccount, setPayerAccount] = useState(init.payerAccount ?? "");
  const [mode, setMode] = useState<SplitMode>(init.mode ?? "EQUAL");
  const [selected, setSelected] = useState<string[]>(init.participants ?? []);
  const [values, setValues] = useState<Record<string, string>>(
    init.values ?? {},
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const amountMinor = toMinor(amount);
  const complete =
    description.trim().length > 0 &&
    Number.isFinite(amountMinor) &&
    amountMinor > 0;

  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    );

  /** The body the API accepts, or the first thing wrong with the draft. */
  const toRequestBody = (): ExpenseBodyResult => {
    if (!complete) return { ok: false, error: INCOMPLETE_EXPENSE };
    const built =
      intent === "edit" && !selected.length
        ? { ok: true as const, splits: [] }
        : buildSplits(mode, selected, values, amountMinor);
    if (!built.ok) return built;
    const mine = paidBy === init.userId;
    const body: ExpenseRequestBody = {
      description: description.trim(),
      amount: amountMinor,
      currency,
      paid_by: paidBy,
      expense_date: expenseDate,
      split_mode: mode,
      splits: built.splits,
    };
    if (intent === "edit") {
      // "" clears; the API keeps a category when the field is omitted/null.
      body.category_id = category || "";
      body.notes = notes;
      // Only the payer may link their own account; null unlinks it.
      if (mine) body.payer_account_id = payerAccount || null;
    } else {
      body.category_id = category || undefined;
      body.notes = notes || undefined;
      if (mine && payerAccount) body.payer_account_id = payerAccount;
    }
    return { ok: true, body };
  };

  /**
   * Validate, send and report: `send` gets the body; a thrown error shows
   * as the form error. Resolves true when the request succeeded.
   */
  const save = async (
    send: (body: ExpenseRequestBody) => Promise<unknown>,
  ): Promise<boolean> => {
    const result = toRequestBody();
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    setBusy(true);
    setError("");
    try {
      await send(result.body);
      return true;
    } catch (cause) {
      setError(errorMessage(cause, "Could not save expense."));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return {
    description,
    setDescription,
    amount,
    setAmount,
    currency,
    setCurrency,
    paidBy,
    setPaidBy: setPaidBy as Dispatch<SetStateAction<string>>,
    expenseDate,
    setExpenseDate,
    category,
    setCategory,
    notes,
    setNotes,
    payerAccount,
    setPayerAccount,
    mode,
    setMode,
    selected,
    setSelected,
    toggle,
    values,
    setValues,
    busy,
    error,
    setError,
    complete,
    toRequestBody,
    save,
  };
}

export type ExpenseDraft = ReturnType<typeof useExpenseDraft>;

/** The fields of an expense, from Description to the form's buttons. */
export function ExpenseFields({
  draft,
  members,
  accounts,
  userId,
  categories,
  lockCurrency = false,
  lockSplit = false,
  autofocus = false,
  submitLabel,
  submitTestId,
  onCancel,
}: {
  draft: ExpenseDraft;
  members: Member[];
  accounts: Account[];
  userId: string;
  /** When given, a Category select is shown. */
  categories?: Category[];
  /** The editor keeps the expense's currency. */
  lockCurrency?: boolean;
  /** The editor keeps the split mode and its participants; only values change. */
  lockSplit?: boolean;
  autofocus?: boolean;
  submitLabel: string;
  submitTestId?: string;
  onCancel: () => void;
}) {
  const { mode, currency } = draft;
  const names = Object.fromEntries(members.map((m) => [m.id, m.name]));
  const participants = lockSplit
    ? draft.selected
    : members.filter((m) => draft.selected.includes(m.id)).map((m) => m.id);
  const unit = splitUnit(mode, currency);
  const valueInputs = mode !== "EQUAL" && participants.length > 0 && (
    <Grid min="150px" gap={3}>
      {participants.map((id) => {
        const name = names[id] || "Member";
        return (
          <Field key={id} label={name}>
            {(a) => (
              <Input
                {...a}
                name={`split-${id}`}
                aria-label={`${mode} for ${name}`}
                value={draft.values[id] || ""}
                onChange={(e) =>
                  draft.setValues({ ...draft.values, [id]: e.target.value })
                }
                type="number"
                inputMode="decimal"
                min="0"
                step={mode === "EXACT" ? "0.01" : "1"}
                placeholder={unit}
              />
            )}
          </Field>
        );
      })}
    </Grid>
  );
  return (
    <>
      <Field label="Description">
        {(a) => (
          <Input
            {...a}
            name="description"
            required
            value={draft.description}
            onChange={(e) => draft.setDescription(e.target.value)}
            placeholder="Dinner, taxi, groceries…"
            data-autofocus={autofocus || undefined}
          />
        )}
      </Field>
      <FieldRow>
        <Field label="Amount">
          {(a) => (
            <AmountInput
              {...a}
              name="amount"
              currency={currency}
              min="0.01"
              step="0.01"
              required
              value={draft.amount}
              onChange={(e) => draft.setAmount(e.target.value)}
            />
          )}
        </Field>
        <Field label="Currency">
          {(a) => (
            <Select
              {...a}
              name="currency"
              value={currency}
              onChange={(e) => draft.setCurrency(e.target.value)}
              disabled={lockCurrency}
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              {currency && !CURRENCIES.includes(currency) && (
                <option value={currency}>{currency}</option>
              )}
            </Select>
          )}
        </Field>
      </FieldRow>
      <FieldRow>
        <Field label="Paid by">
          {(a) => (
            <Select
              {...a}
              name="paid_by"
              value={draft.paidBy}
              onChange={(e) => draft.setPaidBy(e.target.value)}
            >
              {members.map((m) => (
                <option value={m.id} key={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Date">
          {(a) => (
            <Input
              {...a}
              name="expense_date"
              type="date"
              value={draft.expenseDate}
              onChange={(e) => draft.setExpenseDate(e.target.value)}
            />
          )}
        </Field>
      </FieldRow>
      {draft.paidBy === userId && accounts.length > 0 && (
        <AccountSelect
          label="Paid from"
          value={draft.payerAccount}
          onChange={draft.setPayerAccount}
          accounts={accounts}
          currency={currency}
          optional
        />
      )}
      {lockSplit
        ? valueInputs && (
            <fieldset className={s.fieldset}>
              <legend className={s.legend}>{labelize(mode)} values</legend>
              {valueInputs}
            </fieldset>
          )
        : members.length > 0 && (
            <fieldset className={s.fieldset}>
              <legend className={s.legend}>How should it be split?</legend>
              <Stack gap={3}>
                <Segmented
                  label="Split mode"
                  options={SPLIT_MODE_OPTIONS}
                  value={mode}
                  onChange={draft.setMode}
                />
                <ChipRow label="Participants">
                  {members.map((m) => (
                    <Chip
                      key={m.id}
                      selected={draft.selected.includes(m.id)}
                      onClick={() => draft.toggle(m.id)}
                      icon={<Avatar name={m.name} size={20} />}
                    >
                      {m.name}
                    </Chip>
                  ))}
                </ChipRow>
                {valueInputs}
              </Stack>
            </fieldset>
          )}
      {categories && (
        <Field label="Category" optional>
          {(a) => (
            <Select
              {...a}
              name="category_id"
              value={draft.category}
              onChange={(e) => draft.setCategory(e.target.value)}
            >
              <option value="">Uncategorized</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      <Field label="Notes" optional>
        {(a) => (
          <Textarea
            {...a}
            name="notes"
            placeholder="Optional details"
            value={draft.notes}
            onChange={(e) => draft.setNotes(e.target.value)}
          />
        )}
      </Field>
      <FormActions
        error={draft.error}
        primary={
          <Button
            variant="primary"
            type="submit"
            loading={draft.busy}
            disabled={!lockSplit && !draft.selected.length}
            data-testid={submitTestId}
          >
            {submitLabel}
          </Button>
        }
        secondary={
          <Button type="button" onClick={onCancel}>
            Cancel
          </Button>
        }
      />
    </>
  );
}
