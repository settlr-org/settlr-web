"use client";
import { useEffect, useState } from "react";
import { Field, Select } from "../ui";
import { apiFetch, readApiCache } from "../../lib/api";
import { Account, Page, sortAccounts } from "../../lib/wallet";

/** The current user's active wallet accounts (empty until loaded or on error). */
export function useAccounts() {
  const cached = readApiCache<Page<Account>>("/api/v1/accounts");
  const [accounts, setAccounts] = useState<Account[]>(
    cached ? sortAccounts(cached.data) : [],
  );
  useEffect(() => {
    let cancelled = false;
    apiFetch<Page<Account>>("/api/v1/accounts")
      .then((page) => !cancelled && setAccounts(sortAccounts(page.data)))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return accounts;
}

/** "Paid from" / "Received into" picker linking a group payment to a wallet account. */
export function AccountSelect({
  label,
  value,
  onChange,
  accounts,
  name,
  hint,
  currency,
  optional,
}: {
  label: string;
  value: string;
  onChange: (id: string) => void;
  accounts: Account[];
  name?: string;
  hint?: string;
  /** Payment currency: accounts in other currencies are marked. */
  currency?: string;
  optional?: boolean;
}) {
  const options = accounts.filter((a) => !a.archived || a.id === value);
  return (
    <Field label={label} hint={hint} optional={optional}>
      {(a) => (
        <Select
          {...a}
          name={name}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">Not tracked in Wallet</option>
          {options.map((acc) => (
            <option key={acc.id} value={acc.id}>
              {acc.name} · {acc.currency}
              {currency && acc.currency !== currency ? " (converted)" : ""}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}
