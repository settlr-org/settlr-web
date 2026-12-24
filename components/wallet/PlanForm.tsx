"use client";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { DeleteOutlined } from "@ant-design/icons";
import {
  Button,
  Checkbox,
  Chip,
  ChipRow,
  Divider,
  Field,
  FieldRow,
  FormActions,
  Input,
  Segmented,
  Select,
  Sheet,
  Skeleton,
  Stack,
  Textarea,
  useConfirm,
} from "../ui";
import { apiFetch } from "../../lib/api";
import {
  Account,
  CURRENCIES,
  dateInput,
  minorToInput,
  parseAmount,
  Tag,
  TxnType,
  WalletCategory,
} from "../../lib/wallet";
import {
  cadenceLabel,
  INTERVAL_UNITS,
  IntervalUnit,
  PlannedPayment,
  scheduleFields,
  utcDateInput,
} from "../../lib/planning";
import { errorText, walletWrite } from "./data";
import { AmountField } from "./AmountField";

const TYPES: { id: TxnType; label: string }[] = [
  { id: "EXPENSE", label: "Expense" },
  { id: "INCOME", label: "Income" },
  { id: "TRANSFER", label: "Transfer" },
];

/** Categories grouped for an <optgroup> select: own first, then system groups. */
export function useGroupedCategories(categories: WalletCategory[]) {
  return useMemo(() => {
    const groups = new Map<string, WalletCategory[]>();
    for (const c of categories) {
      const key = c.is_system ? c.grouping || "Other" : "Your categories";
      groups.set(key, [...(groups.get(key) ?? []), c]);
    }
    return Array.from(groups.entries()).sort(([a], [b]) =>
      a === "Your categories" ? -1 : b === "Your categories" ? 1 : 0,
    );
  }, [categories]);
}

/** Create or edit a planned payment (recurring or one-time). */
export function PlanFormModal({
  planId,
  accounts,
  categories,
  tags,
  baseCurrency,
  onClose,
  onSaved,
}: {
  planId?: string;
  accounts: Account[];
  categories: WalletCategory[];
  tags: Tag[];
  baseCurrency: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const confirm = useConfirm();
  const active = accounts.filter((a) => !a.archived);
  const [plan, setPlan] = useState<PlannedPayment>();
  const [loaded, setLoaded] = useState(!planId);
  const [type, setType] = useState<TxnType>("EXPENSE");
  const [amountText, setAmountText] = useState("");
  const [accountId, setAccountId] = useState(
    active.find((a) => a.is_default)?.id || active[0]?.id || "",
  );
  const [currencyChoice, setCurrencyChoice] = useState(baseCurrency);
  const [toAccountId, setToAccountId] = useState("");
  const [toAmountText, setToAmountText] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [start, setStart] = useState(dateInput(new Date()));
  const [oneTime, setOneTime] = useState(false);
  const [n, setN] = useState("1");
  const [unit, setUnit] = useState<IntervalUnit>("MONTH");
  const [isActive, setIsActive] = useState(true);
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const grouped = useGroupedCategories(categories);

  useEffect(() => {
    if (!planId) return;
    apiFetch<PlannedPayment>(`/api/v1/planned/${planId}`)
      .then((p) => {
        setPlan(p);
        setType(p.type);
        setAmountText(minorToInput(p.amount));
        setAccountId(p.account_id || "");
        setCurrencyChoice(p.currency);
        setToAccountId(p.to_account_id || "");
        setToAmountText(p.to_amount ? minorToInput(p.to_amount) : "");
        setCategoryId(p.category_id || "");
        setTitle(p.title);
        setDescription(p.description);
        setStart(utcDateInput(p.start_at));
        setOneTime(p.one_time);
        setN(String(p.interval_n ?? 1));
        setUnit(p.interval_unit ?? "MONTH");
        setIsActive(p.active);
        setTagIds((p.tags ?? []).map((t) => t.id));
        setLoaded(true);
      })
      .catch((cause) => {
        setError(errorText(cause, "Could not load this plan."));
        setLoaded(true);
      });
  }, [planId]);

  // Accounts this plan may use: active ones plus whatever it already points at.
  const options = accounts.filter(
    (a) => !a.archived || a.id === accountId || a.id === toAccountId,
  );
  const account = accounts.find((a) => a.id === accountId);
  const toAccount = accounts.find((a) => a.id === toAccountId);
  const currency = account?.currency || currencyChoice;
  const crossCurrency =
    type === "TRANSFER" &&
    Boolean(toAccount) &&
    toAccount!.currency !== currency;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const amount = parseAmount(amountText);
    if (!amount) {
      setError("Enter an amount greater than zero (e.g. 1200 or 300*4).");
      return;
    }
    if (type === "TRANSFER") {
      if (!accountId) {
        setError("Choose the account the transfer leaves from.");
        return;
      }
      if (!toAccountId || toAccountId === accountId) {
        setError("Choose a different account to transfer to.");
        return;
      }
    }
    let toAmount: number | null = null;
    if (crossCurrency) {
      toAmount = parseAmount(toAmountText);
      if (!toAmount) {
        setError(`Enter the amount received in ${toAccount!.currency}.`);
        return;
      }
    }
    const schedule = scheduleFields({ oneTime, n, unit, start });
    if (!schedule.ok) {
      setError(schedule.error);
      return;
    }
    const body = {
      type,
      amount,
      account_id: accountId || null,
      currency,
      to_account_id: type === "TRANSFER" ? toAccountId : null,
      to_amount: toAmount,
      category_id: type === "TRANSFER" ? null : categoryId || null,
      title: title.trim(),
      description: description.trim(),
      active: isActive,
      tag_ids: tagIds,
      ...schedule.value,
    };
    setBusy(true);
    setError("");
    try {
      if (plan) await walletWrite(`/api/v1/planned/${plan.id}`, "PATCH", body);
      else await walletWrite("/api/v1/planned", "POST", body);
      const name = title.trim() || "Plan";
      onSaved(plan ? `“${name}” updated.` : `“${name}” planned.`);
    } catch (cause) {
      setError(errorText(cause, "Could not save the plan."));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!plan) return;
    const ok = await confirm({
      title: "Delete this plan?",
      description:
        "Its waiting payment goes too; payments already made stay in your history.",
      confirmLabel: "Delete plan",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await walletWrite(`/api/v1/planned/${plan.id}`, "DELETE");
      onSaved(`“${plan.title || "Plan"}” deleted.`);
    } catch (cause) {
      setError(errorText(cause, "Could not delete the plan."));
      setBusy(false);
    }
  };

  const categoryField = (
    <Field label="Category">
      {(a) => (
        <Select
          {...a}
          name="category_id"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
        >
          <option value="">No category</option>
          {grouped.map(([group, list]) => (
            <optgroup key={group} label={group}>
              {list.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      )}
    </Field>
  );

  return (
    <Sheet
      wide
      title={plan ? "Edit planned payment" : "Plan a payment"}
      description={
        plan
          ? `${cadenceLabel(plan)} · paid occurrences stay in your history.`
          : "Settlr keeps the next payment waiting until you pay or skip it."
      }
      onClose={onClose}
    >
      {!loaded ? (
        <div role="status" aria-label="Loading">
          <Stack gap={3}>
            <Skeleton height={36} width="60%" />
            <Skeleton height={52} />
            <Skeleton height={44} />
            <Skeleton height={44} />
          </Stack>
        </div>
      ) : (
        <form onSubmit={submit} noValidate>
          <Stack gap={4}>
            <Segmented<TxnType>
              label="Type"
              options={TYPES}
              value={type}
              onChange={setType}
            />

            <AmountField
              large
              autoFocus
              label="Amount"
              currency={currency}
              value={amountText}
              onChange={setAmountText}
            />

            <FieldRow>
              <Field label={type === "TRANSFER" ? "From account" : "Account"}>
                {(a) => (
                  <Select
                    {...a}
                    name="account_id"
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                  >
                    {type !== "TRANSFER" && (
                      <option value="">No account — choose when paying</option>
                    )}
                    {type === "TRANSFER" && !accountId && (
                      <option value="">Choose an account</option>
                    )}
                    {options.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} · {a.currency}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              {!accountId && type !== "TRANSFER" ? (
                <Field label="Currency">
                  {(a) => (
                    <Select
                      {...a}
                      name="currency"
                      value={currencyChoice}
                      onChange={(e) => setCurrencyChoice(e.target.value)}
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </Select>
                  )}
                </Field>
              ) : type === "TRANSFER" ? (
                <Field label="To account">
                  {(a) => (
                    <Select
                      {...a}
                      name="to_account_id"
                      value={toAccountId}
                      onChange={(e) => setToAccountId(e.target.value)}
                    >
                      <option value="">Choose an account</option>
                      {options
                        .filter((a) => a.id !== accountId)
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} · {a.currency}
                          </option>
                        ))}
                    </Select>
                  )}
                </Field>
              ) : (
                categoryField
              )}
            </FieldRow>
            {!accountId && type !== "TRANSFER" && categoryField}
            {crossCurrency && (
              <AmountField
                label="Amount received"
                currency={toAccount!.currency}
                value={toAmountText}
                onChange={setToAmountText}
                hint="The accounts use different currencies."
              />
            )}

            <FieldRow>
              <Field label="Title">
                {(a) => (
                  <Input
                    {...a}
                    name="title"
                    value={title}
                    maxLength={200}
                    placeholder={
                      type === "INCOME"
                        ? "Salary…"
                        : "Rent, internet, insurance…"
                    }
                    onChange={(e) => setTitle(e.target.value)}
                  />
                )}
              </Field>
              <Field label={oneTime ? "Due date" : "First payment"}>
                {(a) => (
                  <Input
                    {...a}
                    type="date"
                    name="start_at"
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                    required
                  />
                )}
              </Field>
            </FieldRow>

            <Field label="Repeat">
              <Stack gap={3}>
                <Segmented<"repeat" | "once">
                  label="Repeat"
                  options={[
                    { id: "repeat", label: "Repeats" },
                    { id: "once", label: "One-time" },
                  ]}
                  value={oneTime ? "once" : "repeat"}
                  onChange={(id) => setOneTime(id === "once")}
                />
                {!oneTime && (
                  <FieldRow>
                    <Field label="Every">
                      {(a) => (
                        <Input
                          {...a}
                          type="number"
                          name="interval_n"
                          min={1}
                          max={1000}
                          inputMode="numeric"
                          value={n}
                          onChange={(e) => setN(e.target.value)}
                        />
                      )}
                    </Field>
                    <Field
                      label="Unit"
                      hint={cadenceLabel({
                        one_time: false,
                        interval_n: Number(n) || 1,
                        interval_unit: unit,
                      })}
                    >
                      {(a) => (
                        <Select
                          {...a}
                          name="interval_unit"
                          value={unit}
                          onChange={(e) =>
                            setUnit(e.target.value as IntervalUnit)
                          }
                        >
                          {INTERVAL_UNITS.map((u) => (
                            <option key={u.value} value={u.value}>
                              {u.label}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                  </FieldRow>
                )}
              </Stack>
            </Field>

            {tags.length > 0 && (
              <Field label="Tags">
                <ChipRow label="Tags">
                  {tags.map((tag) => {
                    const on = tagIds.includes(tag.id);
                    return (
                      <Chip
                        key={tag.id}
                        selected={on}
                        onClick={() =>
                          setTagIds(
                            on
                              ? tagIds.filter((x) => x !== tag.id)
                              : [...tagIds, tag.id],
                          )
                        }
                      >
                        # {tag.name}
                      </Chip>
                    );
                  })}
                </ChipRow>
              </Field>
            )}

            <Field label="Description" optional>
              {(a) => (
                <Textarea
                  {...a}
                  name="description"
                  value={description}
                  maxLength={2000}
                  placeholder="Optional note"
                  onChange={(e) => setDescription(e.target.value)}
                />
              )}
            </Field>

            <Checkbox
              name="active"
              label="Active — keep the next payment waiting"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />

            <FormActions
              error={error}
              primary={
                <Button variant="primary" type="submit" loading={busy}>
                  {plan ? "Save changes" : "Save plan"}
                </Button>
              }
              secondary={
                <Button type="button" onClick={onClose}>
                  Cancel
                </Button>
              }
            />
            {plan && (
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
                    Delete this plan? Its waiting payment goes too; payments
                    already made stay in your history.
                  </span>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    icon={<DeleteOutlined />}
                    disabled={busy}
                    onClick={() => void remove()}
                  >
                    Delete plan
                  </Button>
                </Stack>
              </>
            )}
          </Stack>
        </form>
      )}
    </Sheet>
  );
}
