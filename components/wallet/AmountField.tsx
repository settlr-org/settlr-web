"use client";
import { useId } from "react";
import { Field, Input } from "../ui";
import {
  evaluateExpression,
  formatMoney,
  isExpression,
  parseAmount,
} from "../../lib/wallet";
import s from "./wallet.module.css";

/** Amount input that accepts sums like 1200*4 and shows the live result. */
export function AmountField({
  label,
  currency,
  value,
  onChange,
  autoFocus = false,
  large = false,
  hint,
  id,
}: {
  label: string;
  currency: string;
  value: string;
  onChange: (text: string) => void;
  autoFocus?: boolean;
  large?: boolean;
  hint?: string;
  id?: string;
}) {
  const autoId = useId();
  const inputId = id ?? `${autoId}-amount`;
  const parsed = evaluateExpression(value);
  const minor = parseAmount(value);
  const invalid = Boolean(value) && parsed === null;
  return (
    <Field
      label={`${label} (${currency})`}
      error={invalid ? "Not a valid amount or sum" : undefined}
      hint={
        <span aria-live="polite">
          {!invalid && isExpression(value) && minor
            ? `= ${formatMoney(minor, currency)}`
            : hint || "\u00a0"}
        </span>
      }
    >
      {(a) => (
        <Input
          {...a}
          id={inputId}
          className={large ? s.amountLarge : undefined}
          data-autofocus={autoFocus || undefined}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Field>
  );
}
