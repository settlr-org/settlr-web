"use client";
import { TeamOutlined } from "@ant-design/icons";
import { type FormEvent, useEffect, useState } from "react";
import { ExpenseFields, useExpenseDraft } from "../../components/ExpenseForm";
import {
  AmountInput,
  Button,
  Card,
  EmptyState,
  Field,
  FieldRow,
  FormActions,
  Input,
  Segmented,
  Select,
  Sheet,
  Stack,
  Textarea,
} from "../../components/ui";
import {
  AccountSelect,
  useAccounts,
} from "../../components/wallet/AccountSelect";
import { apiFetch } from "../../lib/api";
import { errorMessage } from "../../lib/errors";
import {
  type Category,
  type Debt,
  type Group,
  type Member,
  money,
} from "../../lib/types";
import { CURRENCIES } from "../../lib/wallet";
import s from "./page.module.css";

/** Values carried over from the wallet editor's "Split with a group". */
export type ExpensePrefill = {
  amount?: string;
  description?: string;
  currency?: string;
  date?: string;
  category?: string;
  notes?: string;
  account?: string;
};

export type QuickAddKind = "expense" | "settle" | "group";

const kinds: { id: QuickAddKind; label: string }[] = [
  { id: "expense", label: "Expense" },
  { id: "settle", label: "Settle up" },
  { id: "group", label: "New group" },
];
const groupTypes = [
  { id: "TRIP", label: "Trip" },
  { id: "HOME", label: "Home" },
  { id: "COUPLE", label: "Couple" },
  { id: "EVENT", label: "Event" },
  { id: "OTHER", label: "Other" },
];

/**
 * The quick-add sheet: one panel, three forms behind a segmented control.
 * Opened by the shell's Add button (`?add=1`), the "c" shortcut, the wallet
 * editor's "Split with a group" (`?add=shared`) and the Home header buttons.
 */
export function QuickAddSheet({
  initial,
  groups,
  userId,
  prefill,
  onClose,
  onDone,
}: {
  initial: QuickAddKind;
  groups: Group[];
  userId: string;
  prefill?: ExpensePrefill;
  onClose: () => void;
  onDone: (kind: QuickAddKind) => void;
}) {
  const [kind, setKind] = useState<QuickAddKind>(initial);
  const needGroup = () => setKind("group");
  return (
    <Sheet
      title="Add"
      description={
        kind === "expense"
          ? "A cost one person paid for a group, split between its members."
          : kind === "settle"
            ? "Record a payment that already happened. This updates everyone’s balance."
            : "Choose a clear name and currency. You can invite people next."
      }
      onClose={onClose}
      wide={kind === "expense"}
    >
      <Stack gap={5}>
        <Segmented
          label="What to add"
          options={kinds}
          value={kind}
          onChange={setKind}
        />
        {kind === "expense" ? (
          <ExpenseForm
            groups={groups}
            userId={userId}
            prefill={prefill}
            onCancel={onClose}
            onDone={() => onDone("expense")}
            onNeedGroup={needGroup}
          />
        ) : kind === "settle" ? (
          <SettleForm
            groups={groups}
            userId={userId}
            onCancel={onClose}
            onDone={() => onDone("settle")}
            onNeedGroup={needGroup}
          />
        ) : (
          <GroupForm onCancel={onClose} onDone={() => onDone("group")} />
        )}
      </Stack>
    </Sheet>
  );
}

function NeedGroup({
  text,
  onNeedGroup,
}: {
  text: string;
  onNeedGroup: () => void;
}) {
  return (
    <EmptyState
      icon={<TeamOutlined />}
      title="You need a group first"
      text={text}
      action={
        <Button variant="primary" icon={<TeamOutlined />} onClick={onNeedGroup}>
          Create a group
        </Button>
      }
    />
  );
}

function ExpenseForm({
  groups,
  userId,
  prefill,
  onCancel,
  onDone,
  onNeedGroup,
}: {
  groups: Group[];
  userId: string;
  prefill?: ExpensePrefill;
  onCancel: () => void;
  onDone: () => void;
  onNeedGroup: () => void;
}) {
  const accounts = useAccounts();
  const [groupId, setGroupId] = useState(groups[0]?.id || "");
  const [members, setMembers] = useState<Member[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const draft = useExpenseDraft({
    userId,
    description: prefill?.description,
    amount: prefill?.amount,
    currency:
      prefill?.currency ||
      groups.find((g) => g.id === groupId)?.currency ||
      "NPR",
    paidBy: userId,
    expenseDate: prefill?.date,
    category: prefill?.category,
    notes: prefill?.notes,
    payerAccount: prefill?.account,
  });
  const { setCurrency, setSelected, setPaidBy, setError } = draft;

  useEffect(() => {
    apiFetch<{ data: Category[] }>("/api/v1/categories")
      .then((r) => setCategories(r.data))
      .catch(() => {});
  }, []);

  // The chosen group sets the currency (unless prefilled) and the members;
  // the payer stays when they belong to it, else the first member.
  useEffect(() => {
    if (!groupId) return;
    const grp = groups.find((g) => g.id === groupId);
    if (grp && !prefill?.currency) setCurrency(grp.currency);
    apiFetch<{ data: Member[] }>(`/api/v1/groups/${groupId}/members`)
      .then((result) => {
        setMembers(result.data);
        setSelected(result.data.map((m) => m.id));
        setPaidBy((current) =>
          result.data.some((m) => m.id === current)
            ? current
            : result.data[0]?.id || userId,
        );
      })
      .catch((cause) =>
        setError(errorMessage(cause, "Could not load group members.")),
      );
  }, [
    groupId,
    groups,
    userId,
    prefill?.currency,
    setCurrency,
    setSelected,
    setPaidBy,
    setError,
  ]);

  useEffect(() => {
    if (groups.length && !groupId) setGroupId(groups[0].id);
  }, [groups, groupId]);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!groupId || !draft.complete) {
      draft.setError("Choose a group and enter a description and amount.");
      return;
    }
    const saved = await draft.save((body) =>
      apiFetch(`/api/v1/groups/${groupId}/expenses`, {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify(body),
      }),
    );
    if (saved) onDone();
  };

  if (!groups.length)
    return (
      <NeedGroup
        text="Create a shared ledger first, then add expenses with equal, exact, percentage, or shares splits."
        onNeedGroup={onNeedGroup}
      />
    );

  return (
    <form onSubmit={save} id="quick-expense">
      <Stack gap={4}>
        <p className={s.formNote}>
          Shared expense in a group.{" "}
          <Button variant="ghost" size="sm" href="/wallet?add=expense">
            Personal transaction (Wallet)
          </Button>
        </p>
        <Field label="Group">
          {(a) => (
            <Select
              {...a}
              value={groupId}
              onChange={(event) => setGroupId(event.target.value)}
              required
              data-autofocus
            >
              {groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name} · {group.currency}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <ExpenseFields
          draft={draft}
          members={members}
          accounts={accounts}
          userId={userId}
          categories={categories}
          submitLabel="Save expense"
          onCancel={onCancel}
        />
      </Stack>
    </form>
  );
}

function SettleForm({
  groups,
  userId,
  onCancel,
  onDone,
  onNeedGroup,
}: {
  groups: Group[];
  userId: string;
  onCancel: () => void;
  onDone: () => void;
  onNeedGroup: () => void;
}) {
  const [groupId, setGroupId] = useState(groups[0]?.id || "");
  const [members, setMembers] = useState<Member[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [fromUser, setFromUser] = useState("");
  const [toUser, setToUser] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const accounts = useAccounts();
  const [fromAccount, setFromAccount] = useState("");
  const group = groups.find((g) => g.id === groupId);
  const groupCurrency = group?.currency || "NPR";

  useEffect(() => {
    if (!groupId) return;
    Promise.all([
      apiFetch<{ data: Member[] }>(`/api/v1/groups/${groupId}/members`),
      apiFetch<{ data: Debt[] }>(`/api/v1/groups/${groupId}/debts`),
    ])
      .then(([m, d]) => {
        setMembers(m.data);
        setDebts(d.data);
        const first = d.data[0];
        if (first) {
          setFromUser(first.from_user);
          setToUser(first.to_user);
          setAmount(String(first.amount / 100));
        } else if (m.data.length >= 2) {
          setFromUser(m.data[0].id);
          setToUser(m.data[1].id);
        }
      })
      .catch((cause) => setError(errorMessage(cause, "Could not load group.")));
  }, [groupId]);

  useEffect(() => {
    if (groups.length && !groupId) setGroupId(groups[0].id);
  }, [groups, groupId]);

  if (!groups.length)
    return (
      <NeedGroup
        text="Create a group and add expenses first — settlements clear the suggested repayments."
        onNeedGroup={onNeedGroup}
      />
    );

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const amt = Math.round(Number(amount) * 100);
    if (!groupId || !fromUser || !toUser || !Number.isFinite(amt) || amt <= 0) {
      setError("Choose a group, payer, recipient, and positive amount.");
      return;
    }
    if (fromUser === toUser) {
      setError("Payer and recipient must be different.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const grp = groups.find((g) => g.id === groupId);
      const created = await apiFetch<{ id: string }>(
        `/api/v1/groups/${groupId}/settlements`,
        {
          method: "POST",
          body: JSON.stringify({
            from_user: fromUser,
            to_user: toUser,
            amount: amt,
            currency: grp?.currency || "NPR",
            note: note || undefined,
            settled_at: new Date().toISOString(),
            ...(fromAccount && fromUser === userId
              ? { from_account_id: fromAccount }
              : {}),
          }),
        },
      );
      // The receiver links their account separately (it is per-user).
      if (fromAccount && toUser === userId && created?.id)
        await apiFetch(`/api/v1/settlements/${created.id}/account`, {
          method: "PUT",
          body: JSON.stringify({ account_id: fromAccount }),
        });
      onDone();
    } catch (x) {
      setError(errorMessage(x, "Could not record settlement."));
    } finally {
      setBusy(false);
    }
  };

  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? id;
  const memberOptions = members.map((m) => (
    <option key={m.id} value={m.id}>
      {m.name}
    </option>
  ));

  return (
    <form onSubmit={submit} id="quick-settle">
      <Stack gap={4}>
        <Field label="Group">
          {(a) => (
            <Select
              {...a}
              value={groupId}
              onChange={(e) => setGroupId(e.target.value)}
              required
              data-autofocus
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} · {g.currency}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {debts.length > 0 && debts[0] && (
          <Card tone="muted" className={s.suggestion}>
            <span className={s.suggestionLabel}>Suggested</span>
            <span>
              {nameOf(debts[0].from_user)} pays {nameOf(debts[0].to_user)}{" "}
              {money(debts[0].amount, group?.currency)}
            </span>
          </Card>
        )}
        <FieldRow>
          <Field label="Who paid?">
            {(a) => (
              <Select
                {...a}
                value={fromUser}
                onChange={(e) => setFromUser(e.target.value)}
                required
              >
                {memberOptions}
              </Select>
            )}
          </Field>
          <Field label="Who received it?">
            {(a) => (
              <Select
                {...a}
                value={toUser}
                onChange={(e) => setToUser(e.target.value)}
                required
              >
                {memberOptions}
              </Select>
            )}
          </Field>
        </FieldRow>
        <Field label="Amount">
          {(a) => (
            <AmountInput
              {...a}
              currency={groupCurrency}
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          )}
        </Field>
        <Field label="Note" optional>
          {(a) => (
            <Input
              {...a}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Bank transfer, cash…"
            />
          )}
        </Field>
        {(fromUser === userId || toUser === userId) && accounts.length > 0 && (
          <AccountSelect
            label={fromUser === userId ? "Paid from" : "Received into"}
            value={fromAccount}
            onChange={setFromAccount}
            accounts={accounts}
            currency={group?.currency}
            hint={
              fromUser === userId
                ? "Leaves this account; it is not counted as spending."
                : "Arrives in this account; it is not counted as income."
            }
          />
        )}
        <FormActions
          error={error}
          primary={
            <Button variant="primary" type="submit" loading={busy}>
              Record settlement
            </Button>
          }
          secondary={
            <Button type="button" onClick={onCancel}>
              Cancel
            </Button>
          }
        />
      </Stack>
    </form>
  );
}

function GroupForm({
  onCancel,
  onDone,
}: {
  onCancel: () => void;
  onDone: () => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const name = String(data.get("name") || "").trim();
    if (!name) {
      setError("Group name is required.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await apiFetch<{ id: string }>("/api/v1/groups", {
        method: "POST",
        body: JSON.stringify({
          name,
          description: data.get("description"),
          currency: data.get("currency"),
          group_type: data.get("group_type"),
          information: data.get("information"),
        }),
      });
      onDone();
    } catch (x) {
      setError(errorMessage(x, "Could not create the group."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} id="quick-group">
      <Stack gap={4}>
        <Field label="Group name">
          {(a) => (
            <Input
              {...a}
              name="name"
              required
              maxLength={100}
              placeholder="Pokhara weekend"
              data-autofocus
            />
          )}
        </Field>
        <Field label="Description" optional>
          {(a) => (
            <Input
              {...a}
              name="description"
              placeholder="What is this group for?"
            />
          )}
        </Field>
        <FieldRow>
          <Field label="Currency">
            {(a) => (
              <Select {...a} name="currency" defaultValue="NPR">
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Group type">
            {(a) => (
              <Select {...a} name="group_type" defaultValue="OTHER">
                {groupTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </FieldRow>
        <Field
          label="Group information"
          optional
          hint="House rules, payment details, or useful context"
        >
          {(a) => <Textarea {...a} name="information" />}
        </Field>
        <FormActions
          error={error}
          primary={
            <Button variant="primary" type="submit" loading={busy}>
              Create group
            </Button>
          }
          secondary={
            <Button type="button" onClick={onCancel}>
              Cancel
            </Button>
          }
        />
      </Stack>
    </form>
  );
}
