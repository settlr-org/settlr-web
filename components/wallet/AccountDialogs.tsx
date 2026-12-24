"use client";
import { FormEvent, useState } from "react";
import { DeleteOutlined, WarningOutlined } from "@ant-design/icons";
import {
  Button,
  Checkbox,
  Dialog,
  Field,
  FieldRow,
  FormActions,
  Input,
  Select,
  Sheet,
  Stack,
  formatAmount,
} from "../ui";
import { ApiError } from "../../lib/api";
import {
  Account,
  CURRENCIES,
  minorToInput,
  missingRatesText,
  evaluateExpression,
  toMinor,
  suggestColour,
} from "../../lib/wallet";
import { errorText, walletWrite } from "./data";
import { ColourPicker, IconPicker } from "./Pickers";
import s from "./wallet.module.css";

/** Create or edit an account. */
export function AccountFormModal({
  account,
  count,
  baseCurrency,
  onClose,
  onSaved,
}: {
  account?: Account;
  count: number;
  baseCurrency: string;
  onClose: () => void;
  onSaved: (account: Account) => void;
}) {
  const [color, setColor] = useState(account?.color || suggestColour(count));
  const [icon, setIcon] = useState(account?.icon || "wallet");
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState<{
    name?: string;
    initial_balance?: string;
  }>({});
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") || "").trim();
    setFieldError({});
    if (!name) {
      setFieldError({ name: "Give the account a name." });
      return;
    }
    const body: Record<string, unknown> = {
      name,
      currency: data.get("currency"),
      color,
      icon,
      include_in_balance: data.get("include_in_balance") === "on",
    };
    if (account) {
      body.archived = data.get("archived") === "on";
      if (data.get("is_default") === "on" && !account.is_default)
        body.is_default = true;
      if (body.currency === account.currency) delete body.currency;
    } else {
      const initial = String(data.get("initial_balance") || "").trim();
      if (initial) {
        const value = evaluateExpression(initial);
        if (value === null) {
          setFieldError({
            initial_balance: "Initial balance must be a number.",
          });
          return;
        }
        body.initial_balance = toMinor(value);
      }
    }
    setBusy(true);
    setError("");
    try {
      const saved = await walletWrite<Account>(
        account ? `/api/v1/accounts/${account.id}` : "/api/v1/accounts",
        account ? "PATCH" : "POST",
        body,
      );
      onSaved(saved);
    } catch (cause) {
      setError(errorText(cause, "Could not save the account."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      title={account ? "Edit account" : "New account"}
      description={
        account
          ? "Currency can only change while the account has no activity."
          : "Bank, cash, card, e-wallet — each account keeps one currency."
      }
      onClose={onClose}
    >
      <form onSubmit={submit} noValidate>
        <Stack gap={4}>
          <Field label="Name" error={fieldError.name}>
            {(a) => (
              <Input
                {...a}
                name="name"
                required
                maxLength={100}
                defaultValue={account?.name}
                placeholder="Bank, Cash, eSewa…"
                data-autofocus
              />
            )}
          </Field>
          <FieldRow>
            <Field label="Currency">
              {(a) => (
                <Select
                  {...a}
                  name="currency"
                  defaultValue={account?.currency || baseCurrency}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              )}
            </Field>
            {!account && (
              <Field
                label="Initial balance"
                optional
                error={fieldError.initial_balance}
              >
                {(a) => (
                  <Input
                    {...a}
                    name="initial_balance"
                    inputMode="decimal"
                    placeholder="0.00"
                    autoComplete="off"
                  />
                )}
              </Field>
            )}
          </FieldRow>
          <ColourPicker value={color} onChange={setColor} />
          <IconPicker value={icon} color={color} onChange={setIcon} />
          <Checkbox
            name="include_in_balance"
            defaultChecked={account?.include_in_balance ?? true}
            label="Count in total balance"
          />
          {account && (
            <>
              <Checkbox
                name="is_default"
                defaultChecked={account.is_default}
                disabled={account.is_default}
                label="Default account"
              />
              <Checkbox
                name="archived"
                defaultChecked={account.archived}
                label="Archived (hidden from pickers)"
              />
            </>
          )}
          <FormActions
            error={error}
            primary={
              <Button variant="primary" type="submit" loading={busy}>
                {account ? "Save account" : "Create account"}
              </Button>
            }
            secondary={
              <Button type="button" onClick={onClose}>
                Cancel
              </Button>
            }
          />
        </Stack>
      </form>
    </Sheet>
  );
}

/** Set a target balance; the API posts the difference as an adjustment. */
export function AdjustBalanceModal({
  account,
  onClose,
  onSaved,
}: {
  account: Account;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [value, setValue] = useState(minorToInput(account.balance));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const incomplete = (account.missing_rates ?? []).length > 0;
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = evaluateExpression(value);
    if (parsed === null) {
      setError("Enter the balance the account should have.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await walletWrite(`/api/v1/accounts/${account.id}/adjust`, "POST", {
        balance: toMinor(parsed),
      });
      onSaved();
    } catch (cause) {
      setError(
        cause instanceof ApiError && cause.code === "RATES_UNAVAILABLE"
          ? `Part of this balance is in another currency with no exchange rate (${missingRatesText(account.missing_rates) || "unknown pair"}). Add a rate in Settings → Exchange rates, then try again.`
          : errorText(cause, "Could not set the balance."),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      title="Set balance"
      description={`Current balance ${formatAmount(account.balance, account.currency, { sign: "auto" })}. The difference is recorded as a balance adjustment.`}
      onClose={onClose}
    >
      <form onSubmit={submit} noValidate>
        <Stack gap={4}>
          {incomplete && (
            <p className={s.note}>
              <WarningOutlined aria-hidden="true" />
              <span>
                This balance is incomplete: no rate for{" "}
                {missingRatesText(account.missing_rates)}.{" "}
                <a href="/settings#rates">Add an exchange rate</a> first.
              </span>
            </p>
          )}
          <Field label={`New balance (${account.currency})`}>
            {(a) => (
              <Input
                {...a}
                data-autofocus
                inputMode="decimal"
                autoComplete="off"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            )}
          </Field>
          <FormActions
            error={error}
            primary={
              <Button variant="primary" type="submit" loading={busy}>
                Set balance
              </Button>
            }
            secondary={
              <Button type="button" onClick={onClose}>
                Cancel
              </Button>
            }
          />
        </Stack>
      </form>
    </Dialog>
  );
}

/** Deleting an account needs its name typed back, since its transactions go with it. */
export function DeleteAccountModal({
  account,
  onClose,
  onDeleted,
}: {
  account: Account;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const matches = typed.trim() === account.name.trim();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!matches) return;
    setBusy(true);
    try {
      await walletWrite(`/api/v1/accounts/${account.id}`, "DELETE");
      onDeleted();
    } catch (cause) {
      setError(errorText(cause, "Could not delete the account."));
      setBusy(false);
    }
  };
  return (
    <Dialog
      title="Delete account?"
      description="Its transactions are deleted too, and group expenses or settlements paid from it are unlinked. This cannot be undone."
      onClose={onClose}
    >
      <form onSubmit={submit} noValidate>
        <Stack gap={4}>
          <Field label={`Type “${account.name}” to confirm`}>
            {(a) => (
              <Input
                {...a}
                data-autofocus
                value={typed}
                autoComplete="off"
                onChange={(e) => setTyped(e.target.value)}
              />
            )}
          </Field>
          <FormActions
            error={error}
            primary={
              <Button
                variant="danger"
                type="submit"
                icon={<DeleteOutlined />}
                disabled={!matches}
                loading={busy}
              >
                Delete account
              </Button>
            }
            secondary={
              <Button type="button" onClick={onClose}>
                Keep account
              </Button>
            }
          />
        </Stack>
      </form>
    </Dialog>
  );
}
