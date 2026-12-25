"use client";
import { FormEvent, useMemo, useState } from "react";
import { DeleteOutlined } from "@ant-design/icons";
import {
  Badge,
  Button,
  Chip,
  ChipRow,
  Divider,
  Field,
  FieldRow,
  FormActions,
  Input,
  Select,
  Sheet,
  Stack,
  useConfirm,
} from "../ui";
import {
  Account,
  CURRENCIES,
  minorToInput,
  parseAmount,
  WalletCategory,
} from "../../lib/wallet";
import { Budget } from "../../lib/planning";
import { errorText, walletWrite } from "./data";
import { AmountField } from "./AmountField";

/** Toggle chips for a multi-select where "none selected" means "all". */
function ChipSelect<T extends { id: string; name: string }>({
  legend,
  allLabel,
  items,
  groups,
  value,
  onChange,
  note,
}: {
  legend: string;
  allLabel: string;
  items?: T[];
  groups?: [string, T[]][];
  value: string[];
  onChange: (ids: string[]) => void;
  /** A sentence after the selection count. */
  note?: string;
}) {
  const toggle = (id: string) =>
    onChange(
      value.includes(id) ? value.filter((x) => x !== id) : [...value, id],
    );
  const chip = (item: T) => (
    <Chip
      key={item.id}
      selected={value.includes(item.id)}
      onClick={() => toggle(item.id)}
    >
      {item.name}
    </Chip>
  );
  return (
    <Field
      label={legend}
      hint={`${value.length ? `${value.length} selected` : allLabel}${note ? `. ${note}` : ""}`}
    >
      <Stack gap={2}>
        <ChipRow label={legend}>
          <Chip selected={!value.length} onClick={() => onChange([])}>
            {allLabel}
          </Chip>
          {items?.map(chip)}
        </ChipRow>
        {groups?.map(([group, list]) => (
          <ChipRow key={group} label={`${legend}: ${group}`}>
            <Badge>{group}</Badge>
            {list.map(chip)}
          </ChipRow>
        ))}
      </Stack>
    </Field>
  );
}

/** Create or edit a budget. Empty category/account lists mean "all". */
export function BudgetFormModal({
  budget,
  accounts,
  categories,
  baseCurrency,
  onClose,
  onSaved,
}: {
  budget?: Budget;
  accounts: Account[];
  categories: WalletCategory[];
  baseCurrency: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const confirm = useConfirm();
  const [name, setName] = useState(budget?.name ?? "");
  const [amountText, setAmountText] = useState(
    budget ? minorToInput(budget.amount) : "",
  );
  const [currency, setCurrency] = useState(budget?.currency ?? baseCurrency);
  const [categoryIds, setCategoryIds] = useState(budget?.category_ids ?? []);
  const [accountIds, setAccountIds] = useState(budget?.account_ids ?? []);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const groups = useMemo(() => {
    const map = new Map<string, WalletCategory[]>();
    for (const c of categories) {
      const key = c.is_system ? c.grouping || "Other" : "Your categories";
      map.set(key, [...(map.get(key) ?? []), c]);
    }
    return Array.from(map.entries()).sort(([a], [b]) =>
      a === "Your categories" ? -1 : b === "Your categories" ? 1 : 0,
    );
  }, [categories]);
  const accountItems = accounts.filter(
    (a) => !a.archived || accountIds.includes(a.id),
  );

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const amount = parseAmount(amountText);
    if (!name.trim()) {
      setError("Give the budget a name.");
      return;
    }
    if (!amount) {
      setError("Enter a limit greater than zero.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await walletWrite(
        budget ? `/api/v1/budgets/${budget.id}` : "/api/v1/budgets",
        budget ? "PATCH" : "POST",
        {
          name: name.trim(),
          amount,
          currency,
          category_ids: categoryIds,
          account_ids: accountIds,
        },
      );
      onSaved(
        budget ? `“${name.trim()}” saved.` : `Budget “${name.trim()}” created.`,
      );
    } catch (cause) {
      setError(errorText(cause, "Could not save the budget."));
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!budget) return;
    const ok = await confirm({
      title: "Delete this budget?",
      description: "Your transactions are not affected.",
      confirmLabel: "Delete budget",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await walletWrite(`/api/v1/budgets/${budget.id}`, "DELETE");
      onSaved(`“${budget.name}” deleted.`);
    } catch (cause) {
      setError(errorText(cause, "Could not delete the budget."));
      setBusy(false);
    }
  };

  return (
    <Sheet
      wide
      title={budget ? "Edit budget" : "New budget"}
      description="A spending limit for each period. Your share of group expenses counts."
      onClose={onClose}
    >
      <form onSubmit={submit} noValidate>
        <Stack gap={4}>
          <Field label="Name">
            {(a) => (
              <Input
                {...a}
                name="name"
                value={name}
                maxLength={100}
                placeholder="Food & dining, Travel, Everything…"
                onChange={(e) => setName(e.target.value)}
                data-autofocus
              />
            )}
          </Field>
          <FieldRow>
            <AmountField
              label="Limit per period"
              currency={currency}
              value={amountText}
              onChange={setAmountText}
            />
            <Field label="Currency">
              {(a) => (
                <Select
                  {...a}
                  name="currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              )}
            </Field>
          </FieldRow>
          <ChipSelect
            legend="Categories"
            allLabel="All categories"
            groups={groups}
            value={categoryIds}
            onChange={setCategoryIds}
          />
          <ChipSelect
            legend="Accounts"
            allLabel="All accounts"
            items={accountItems}
            value={accountIds}
            onChange={setAccountIds}
            note="With all accounts, every group share counts. With chosen accounts, a group share counts only when you paid it from one of them."
          />
          <FormActions
            error={error}
            primary={
              <Button variant="primary" type="submit" loading={busy}>
                {budget ? "Save changes" : "Create budget"}
              </Button>
            }
            secondary={
              <Button type="button" onClick={onClose}>
                Cancel
              </Button>
            }
          />
          {budget && (
            <>
              <Divider />
              <Stack
                direction="row"
                justify="space-between"
                align="center"
                gap={3}
                wrap
              >
                <span>
                  Delete this budget? Your transactions are not affected.
                </span>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  icon={<DeleteOutlined />}
                  disabled={busy}
                  onClick={() => void remove()}
                >
                  Delete budget
                </Button>
              </Stack>
            </>
          )}
        </Stack>
      </form>
    </Sheet>
  );
}
