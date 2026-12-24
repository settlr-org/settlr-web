"use client";
import {
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  EllipsisOutlined,
  PlusOutlined,
  SettingOutlined,
  SwapOutlined,
  UserAddOutlined,
} from "@ant-design/icons";
import { useParams } from "next/navigation";
import { type FormEvent, useMemo, useState } from "react";
import { useSession } from "../../../components/SessionProvider";
import { PageTitle } from "../../../components/shell/AppShell";
import {
  Amount,
  AmountInput,
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  ChipRow,
  EmptyState,
  ErrorState,
  Field,
  FieldRow,
  FormActions,
  Grid,
  IconButton,
  InlineError,
  Input,
  List,
  ListRow,
  Menu,
  PageHeader,
  Section,
  Segmented,
  Select,
  Sheet,
  Skeleton,
  SkeletonRows,
  Stack,
  Stat,
  Tabs,
  Textarea,
  formatAmount,
  useConfirm,
  useToast,
} from "../../../components/ui";
import { usePageData } from "../../../components/usePageData";
import { useAccounts } from "../../../components/wallet/AccountSelect";
import { apiDownload, apiFetch } from "../../../lib/api";
import { formatDate } from "../../../lib/dates";
import { plural } from "../../../lib/format";
import {
  SPLIT_MODES,
  type SplitMode,
  buildSplits,
  toMinor,
} from "../../../lib/splits";
import {
  type Debt,
  type Expense,
  type Friend,
  type Group,
  type Member,
  type Settlement,
  labelize,
  todayISO,
} from "../../../lib/types";
import type { Account } from "../../../lib/wallet";
import s from "./page.module.css";

type GroupBalances = {
  data: { user_id: string; amount: number }[];
  currency: string;
};
type Tab = "expenses" | "balances" | "settlements";
type SheetKind = "expense" | "settle" | "member" | null;

const splitLabel = (mode: string) => `${labelize(mode || "EQUAL")} split`;

/** The signed-in user's part of an expense in minor units, when the splits are known. */
function shareOf(expense: Expense, userId: string): number | null {
  const splits = expense.splits;
  if (!splits?.length) return null;
  const mine = splits.find((split) => split.user_id === userId);
  if (!mine) return 0;
  switch (expense.split_mode) {
    case "EXACT":
      return mine.amount ?? null;
    case "PERCENTAGE":
      return mine.percentage == null
        ? null
        : Math.round((expense.amount * mine.percentage) / 100);
    case "SHARES": {
      const total = splits.reduce((n, split) => n + (split.shares ?? 0), 0);
      return total && mine.shares != null
        ? Math.round((expense.amount * mine.shares) / total)
        : null;
    }
    default:
      return Math.round(expense.amount / splits.length);
  }
}

/** "Paid from" / "Received into": links a payment to one of the user's wallet accounts. */
function AccountField({
  label,
  value,
  onChange,
  accounts,
  currency,
  hint,
}: {
  label: string;
  value: string;
  onChange: (id: string) => void;
  accounts: Account[];
  currency: string;
  hint?: string;
}) {
  const options = accounts.filter((a) => !a.archived || a.id === value);
  return (
    <Field label={label} hint={hint} optional>
      {(a) => (
        <Select
          {...a}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">Not tracked in Wallet</option>
          {options.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name} · {account.currency}
              {account.currency !== currency ? " (converted)" : ""}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

export default function GroupDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useSession();
  const confirm = useConfirm();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("expenses");
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [editingSettlement, setEditingSettlement] = useState<Settlement>();
  const [presetDebt, setPresetDebt] = useState<Debt>();
  const [actionError, setActionError] = useState("");
  const [search, setSearch] = useState("");
  const { data, loading, failure, reload } = usePageData(
    async () => {
      const [g, m, f, e, b, d, st] = await Promise.all([
        apiFetch<Group>(`/api/v1/groups/${id}`),
        apiFetch<{ data: Member[] }>(`/api/v1/groups/${id}/members`),
        apiFetch<{ data: Friend[] }>("/api/v1/friends"),
        apiFetch<{ data: Expense[] }>(
          `/api/v1/groups/${id}/expenses?limit=100`,
        ),
        apiFetch<GroupBalances>(`/api/v1/groups/${id}/balances`),
        apiFetch<{ data: Debt[] }>(`/api/v1/groups/${id}/debts`),
        apiFetch<{ data: Settlement[] }>(
          `/api/v1/groups/${id}/settlements?limit=100`,
        ),
      ]);
      return {
        group: g,
        members: m.data,
        friends: f.data,
        expenses: e.data,
        balances: b,
        debts: d.data,
        settlements: st.data,
      };
    },
    [id],
    "Unable to open this group.",
  );
  const group = data?.group;
  const members = useMemo(() => data?.members ?? [], [data]);
  const expenses = data?.expenses ?? [];
  const debts = data?.debts ?? [];
  const settlements = data?.settlements ?? [];
  const currency = group?.currency || "NPR";
  const names = useMemo(
    () => Object.fromEntries(members.map((m) => [m.id, m.name])),
    [members],
  );
  const nameOf = (userId: string) => names[userId] || userId;
  const balanceOf = (userId: string) =>
    data?.balances?.data.find((x) => x.user_id === userId)?.amount ?? 0;
  const mine = user ? balanceOf(user.id) : 0;
  const visibleExpenses = expenses.filter((expense) =>
    expense.description.toLowerCase().includes(search.toLowerCase()),
  );

  const openSettle = (settlement?: Settlement, debt?: Debt) => {
    setEditingSettlement(settlement);
    setPresetDebt(debt);
    setSheet("settle");
  };
  const closeSheet = () => {
    setSheet(null);
    setEditingSettlement(undefined);
    setPresetDebt(undefined);
  };
  const done = (message: string) => {
    closeSheet();
    toast({ message });
    void reload();
  };
  const removeSettlement = async (settlement: Settlement) => {
    if (
      !(await confirm({
        title: "Delete settlement?",
        description: "This settlement will be permanently removed.",
        confirmLabel: "Delete settlement",
        danger: true,
      }))
    )
      return;
    try {
      await apiFetch(`/api/v1/settlements/${settlement.id}`, {
        method: "DELETE",
      });
      toast({ message: "Settlement deleted." });
      await reload();
    } catch (x) {
      setActionError(
        x instanceof Error ? x.message : "Could not delete settlement.",
      );
    }
  };

  const title = group?.name || "Group";
  const description = group
    ? `${labelize(group.group_type || "OTHER")} · ${plural(members.length, "member")} · ${group.currency}`
    : "Loading the shared ledger…";

  return (
    <>
      <PageTitle title={title} />
      <PageHeader
        back={{ href: "/groups", label: "Groups" }}
        title={title}
        description={description}
        actions={
          group && (
            <>
              <Button icon={<SwapOutlined />} onClick={() => openSettle()}>
                Settle up
              </Button>
              <Button
                variant="primary"
                icon={<PlusOutlined />}
                onClick={() => setSheet("expense")}
                data-testid="group-add-expense"
              >
                Add expense
              </Button>
              <Menu
                label="More actions"
                items={[
                  {
                    label: "Manage group",
                    icon: <SettingOutlined />,
                    href: `/groups/${id}/manage`,
                  },
                  {
                    label: "Add member",
                    icon: <UserAddOutlined />,
                    onSelect: () => setSheet("member"),
                  },
                  "separator",
                  {
                    label: "Export CSV",
                    icon: <DownloadOutlined />,
                    onSelect: () =>
                      void apiDownload(
                        `/api/v1/groups/${id}/export.csv`,
                        `${group.name}.csv`,
                      ),
                  },
                  {
                    label: "Export JSON",
                    icon: <DownloadOutlined />,
                    onSelect: () =>
                      void apiDownload(
                        `/api/v1/groups/${id}/export.json`,
                        `${group.name}.json`,
                      ),
                  },
                ]}
                trigger={({ open: _open, ...props }) => (
                  <IconButton
                    label="More"
                    icon={<EllipsisOutlined />}
                    {...props}
                  />
                )}
              />
            </>
          )
        }
      >
        {group && (
          <Tabs
            label="Group views"
            value={tab}
            onChange={setTab}
            className={s.tabs}
            tabs={[
              { id: "expenses", label: "Expenses", count: expenses.length },
              { id: "balances", label: "Balances" },
              {
                id: "settlements",
                label: "Settlements",
                count: settlements.length,
              },
            ]}
          />
        )}
      </PageHeader>

      {loading ? (
        <Stack gap={5}>
          <Card hero>
            <Grid min="200px">
              {[0, 1, 2].map((i) => (
                <Stack key={i} gap={2}>
                  <Skeleton width="40%" height={14} />
                  <Skeleton width="70%" height={28} />
                  <Skeleton width="55%" height={14} />
                </Stack>
              ))}
            </Grid>
          </Card>
          <Card flush>
            <SkeletonRows count={5} />
          </Card>
        </Stack>
      ) : failure ? (
        <Card>
          <ErrorState
            message={failure.message}
            retry={failure.kind === "retry" ? reload : undefined}
            back={
              failure.kind === "missing"
                ? { href: "/groups", label: "All groups" }
                : undefined
            }
          />
        </Card>
      ) : (
        group && (
          <Stack gap={5}>
            {actionError && (
              <InlineError
                message={actionError}
                onDismiss={() => setActionError("")}
              />
            )}

            <Card hero>
              <Grid min="200px">
                <Stat
                  label="Your balance"
                  value={
                    <Amount
                      minor={mine}
                      currency={currency}
                      tone="auto"
                      sign="auto"
                      size="title"
                    />
                  }
                  hint={
                    mine > 0
                      ? `You are owed ${formatAmount(mine, currency)}`
                      : mine < 0
                        ? `You owe ${formatAmount(Math.abs(mine), currency)}`
                        : "You’re settled — no one owes anything"
                  }
                />
                <Stat
                  label="Group spending"
                  value={
                    <Amount
                      minor={expenses.reduce((n, e) => n + e.amount, 0)}
                      currency={currency}
                      size="title"
                    />
                  }
                  hint={`${plural(expenses.length, "expense")} recorded`}
                />
                <Stat
                  label="Members"
                  value={
                    <span className={s.memberStack}>
                      {members.slice(0, 4).map((m) => (
                        <Avatar key={m.id} name={m.name} size={32} />
                      ))}
                      <span>{members.length}</span>
                    </span>
                  }
                  hint={
                    debts.length
                      ? `${plural(debts.length, "payment")} to settle`
                      : "Everyone is settled"
                  }
                />
              </Grid>
            </Card>

            {tab === "expenses" && (
              <Section
                title="Expenses"
                meta={plural(expenses.length, "entry", "entries")}
                action={
                  expenses.length > 0 && (
                    <Input
                      type="search"
                      aria-label="Search expenses"
                      placeholder="Search expenses"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      className={s.search}
                    />
                  )
                }
              >
                <Card flush>
                  {expenses.length ? (
                    <List aria-label="Expenses">
                      {visibleExpenses.map((e) => {
                        const payer = names[e.paid_by] || "group member";
                        const paidByMe = e.paid_by === user?.id;
                        const share = user ? shareOf(e, user.id) : null;
                        return (
                          <li key={e.id}>
                            <ListRow
                              href={`/expenses/${e.id}`}
                              leading={<Avatar name={payer} />}
                              title={e.description}
                              meta={`${payer} paid · ${formatDate(e.expense_date)}`}
                              trailing={
                                <>
                                  <Amount
                                    minor={e.amount}
                                    currency={e.currency}
                                  />
                                  {paidByMe ? (
                                    <Badge tone="positive">You paid</Badge>
                                  ) : share !== null ? (
                                    <span className={s.rowSub}>
                                      Your share{" "}
                                      <Amount
                                        minor={-share}
                                        currency={e.currency}
                                        tone="out"
                                        sign="auto"
                                      />
                                    </span>
                                  ) : (
                                    <Badge>{splitLabel(e.split_mode)}</Badge>
                                  )}
                                </>
                              }
                            />
                          </li>
                        );
                      })}
                    </List>
                  ) : (
                    <EmptyState
                      icon={<PlusOutlined />}
                      title="No expenses yet"
                      text="Add the first expense to begin calculating balances."
                      action={
                        <Button
                          variant="primary"
                          icon={<PlusOutlined />}
                          onClick={() => setSheet("expense")}
                        >
                          Add expense
                        </Button>
                      }
                    />
                  )}
                  {expenses.length > 0 && !visibleExpenses.length && (
                    <EmptyState
                      title="No matching expenses"
                      text="Try another search."
                    />
                  )}
                </Card>
              </Section>
            )}

            {tab === "balances" && (
              <>
                <Section
                  title="Balances"
                  meta={plural(members.length, "person", "people")}
                >
                  <Card flush>
                    <List aria-label="Member balances">
                      {members.map((m) => {
                        const amount = balanceOf(m.id);
                        return (
                          <li key={m.id}>
                            <ListRow
                              leading={<Avatar name={m.name} />}
                              title={
                                m.id === user?.id ? `${m.name} (you)` : m.name
                              }
                              meta={labelize(m.role)}
                              trailing={
                                <>
                                  <Amount
                                    minor={amount}
                                    currency={currency}
                                    tone="auto"
                                    sign="auto"
                                  />
                                  <Badge
                                    tone={
                                      amount > 0
                                        ? "positive"
                                        : amount < 0
                                          ? "negative"
                                          : "neutral"
                                    }
                                  >
                                    {amount > 0
                                      ? "Is owed"
                                      : amount < 0
                                        ? "Owes"
                                        : "Settled"}
                                  </Badge>
                                </>
                              }
                            />
                          </li>
                        );
                      })}
                    </List>
                  </Card>
                </Section>
                <Section
                  title="Suggested repayments"
                  meta="Simplified to the fewest useful payments"
                  action={
                    debts.length > 0 && (
                      <Button
                        size="sm"
                        icon={<SwapOutlined />}
                        onClick={() => openSettle()}
                      >
                        Settle up
                      </Button>
                    )
                  }
                >
                  <Card flush>
                    {debts.length ? (
                      <List aria-label="Suggested repayments">
                        {debts.map((d, i) => (
                          <li key={`${d.from_user}-${d.to_user}-${i}`}>
                            <ListRow
                              onClick={() => openSettle(undefined, d)}
                              chevron
                              leading={<Avatar name={nameOf(d.from_user)} />}
                              title={`${nameOf(d.from_user)} pays ${nameOf(d.to_user)}`}
                              meta="Record this payment with Settle up"
                              trailing={
                                <Amount minor={d.amount} currency={currency} />
                              }
                            />
                          </li>
                        ))}
                      </List>
                    ) : (
                      <EmptyState
                        title="All settled"
                        text="There are no outstanding balances in this group."
                      />
                    )}
                  </Card>
                </Section>
              </>
            )}

            {tab === "settlements" && (
              <Section
                title="Settlements"
                meta={plural(settlements.length, "recorded payment")}
              >
                <Card flush>
                  {settlements.length ? (
                    <List aria-label="Settlements">
                      {settlements.map((st) => (
                        <li key={st.id}>
                          <ListRow
                            leading={<Avatar name={nameOf(st.from_user)} />}
                            title={`${nameOf(st.from_user)} paid ${nameOf(st.to_user)}`}
                            meta={`${st.note || "Payment"} · ${formatDate(st.settled_at)}`}
                            trailing={
                              <span className={s.rowActions}>
                                <Amount
                                  minor={st.amount}
                                  currency={st.currency}
                                />
                                <Menu
                                  label={`Actions for settlement ${formatAmount(st.amount, st.currency)}`}
                                  items={[
                                    {
                                      label: "Edit settlement",
                                      icon: <EditOutlined />,
                                      onSelect: () => openSettle(st),
                                    },
                                    {
                                      label: "Delete settlement",
                                      icon: <DeleteOutlined />,
                                      danger: true,
                                      onSelect: () => void removeSettlement(st),
                                    },
                                  ]}
                                  trigger={({ open: _open, ...props }) => (
                                    <IconButton
                                      label={`Settlement ${formatAmount(st.amount, st.currency)} actions`}
                                      icon={<EllipsisOutlined />}
                                      size="sm"
                                      {...props}
                                    />
                                  )}
                                />
                              </span>
                            }
                          />
                        </li>
                      ))}
                    </List>
                  ) : (
                    <EmptyState
                      icon={<SwapOutlined />}
                      title="No settlements yet"
                      text="Payments recorded with Settle up appear here."
                      action={
                        <Button
                          icon={<SwapOutlined />}
                          onClick={() => openSettle()}
                        >
                          Settle up
                        </Button>
                      }
                    />
                  )}
                </Card>
              </Section>
            )}
          </Stack>
        )
      )}

      {sheet === "expense" && group && user && (
        <ExpenseSheet
          group={group}
          members={members}
          userId={user.id}
          onClose={closeSheet}
          onDone={() => done("Expense added.")}
        />
      )}
      {sheet === "settle" && group && user && (
        <SettlementSheet
          group={group}
          members={members}
          debts={presetDebt ? [presetDebt, ...debts] : debts}
          settlement={editingSettlement}
          userId={user.id}
          onClose={closeSheet}
          onDone={() =>
            done(
              editingSettlement ? "Settlement saved." : "Settlement recorded.",
            )
          }
        />
      )}
      {sheet === "member" && group && (
        <MemberSheet
          groupId={id}
          friends={data?.friends ?? []}
          members={members}
          onClose={closeSheet}
          onDone={() => done("Member added.")}
        />
      )}
    </>
  );
}

function ExpenseSheet({
  group,
  members,
  userId,
  onClose,
  onDone,
}: {
  group: Group;
  members: Member[];
  userId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [mode, setMode] = useState<SplitMode>("EQUAL");
  const [selected, setSelected] = useState<string[]>(members.map((m) => m.id));
  const [values, setValues] = useState<Record<string, string>>({});
  const [currency, setCurrency] = useState(group.currency);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const accounts = useAccounts();
  const [paidBy, setPaidBy] = useState(userId);
  const [payerAccount, setPayerAccount] = useState("");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const amount = toMinor(data.get("amount") as string | null);
    const built = buildSplits(mode, selected, values, amount);
    if (!built.ok) {
      setError(built.error);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await apiFetch(`/api/v1/groups/${group.id}/expenses`, {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({
          description: data.get("description"),
          amount,
          currency: data.get("currency"),
          paid_by: data.get("paid_by"),
          category_id: data.get("category_id") || undefined,
          notes: data.get("notes"),
          expense_date: data.get("expense_date"),
          split_mode: mode,
          splits: built.splits,
          ...(payerAccount && paidBy === userId
            ? { payer_account_id: payerAccount }
            : {}),
        }),
      });
      onDone();
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not save expense.");
    } finally {
      setBusy(false);
    }
  };
  const toggle = (memberId: string) =>
    setSelected((current) =>
      current.includes(memberId)
        ? current.filter((x) => x !== memberId)
        : [...current, memberId],
    );
  return (
    <Sheet
      wide
      title="Add an expense"
      description="Choose participants and a split method. Settlr validates every cent."
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <Stack gap={4}>
          <Field label="Description">
            {(a) => (
              <Input
                {...a}
                name="description"
                required
                placeholder="Dinner, rent, taxi…"
                data-autofocus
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
                  required
                  min="0.01"
                />
              )}
            </Field>
            <Field label="Currency">
              {(a) => (
                <Select
                  {...a}
                  name="currency"
                  value={currency}
                  onChange={(event) => setCurrency(event.target.value)}
                >
                  {Array.from(
                    new Set([group.currency, "NPR", "USD", "EUR", "INR"]),
                  ).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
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
                  value={paidBy}
                  onChange={(e) => setPaidBy(e.target.value)}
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
                  defaultValue={todayISO()}
                />
              )}
            </Field>
          </FieldRow>
          {paidBy === userId && accounts.length > 0 && (
            <AccountField
              label="Paid from"
              value={payerAccount}
              onChange={setPayerAccount}
              accounts={accounts}
              currency={group.currency}
            />
          )}
          <Segmented
            label="How should it be split?"
            value={mode}
            onChange={setMode}
            options={SPLIT_MODES.map((x) => ({ id: x, label: labelize(x) }))}
          />
          <ChipRow label="Participants">
            {members.map((m) => (
              <Chip
                key={m.id}
                selected={selected.includes(m.id)}
                onClick={() => toggle(m.id)}
              >
                {m.name}
              </Chip>
            ))}
          </ChipRow>
          {mode !== "EQUAL" && selected.length > 0 && (
            <Grid min="150px" gap={3}>
              {members
                .filter((m) => selected.includes(m.id))
                .map((m) => (
                  <Field key={m.id} label={m.name}>
                    {(a) => (
                      <Input
                        {...a}
                        aria-label={`${mode} for ${m.name}`}
                        value={values[m.id] || ""}
                        onChange={(e) =>
                          setValues({ ...values, [m.id]: e.target.value })
                        }
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step={mode === "EXACT" ? "0.01" : "1"}
                        placeholder={
                          mode === "EXACT"
                            ? currency
                            : mode === "PERCENTAGE"
                              ? "%"
                              : "shares"
                        }
                      />
                    )}
                  </Field>
                ))}
            </Grid>
          )}
          <Field label="Notes" optional>
            {(a) => (
              <Textarea {...a} name="notes" placeholder="Optional details" />
            )}
          </Field>
          <FormActions
            error={error}
            primary={
              <Button
                variant="primary"
                type="submit"
                loading={busy}
                disabled={!selected.length}
                data-testid="expense-submit"
              >
                Save expense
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

function SettlementSheet({
  group,
  members,
  debts,
  settlement,
  userId,
  onClose,
  onDone,
}: {
  group: Group;
  members: Member[];
  debts: Debt[];
  settlement?: Settlement;
  userId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const first = debts[0];
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const accounts = useAccounts();
  const [fromUser, setFromUser] = useState(
    settlement?.from_user || first?.from_user || "",
  );
  const [toUser, setToUser] = useState(
    settlement?.to_user || first?.to_user || "",
  );
  const [account, setAccount] = useState(settlement?.account_id || "");
  const mySide =
    fromUser === userId ? "payer" : toUser === userId ? "receiver" : null;
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const saved = await apiFetch<{ id?: string }>(
        settlement
          ? `/api/v1/settlements/${settlement.id}`
          : `/api/v1/groups/${group.id}/settlements`,
        {
          method: settlement ? "PATCH" : "POST",
          body: JSON.stringify(
            settlement
              ? {
                  amount: Math.round(Number(d.get("amount")) * 100),
                  note: d.get("note"),
                }
              : {
                  from_user: d.get("from_user"),
                  to_user: d.get("to_user"),
                  amount: Math.round(Number(d.get("amount")) * 100),
                  currency: group.currency,
                  note: d.get("note"),
                  settled_at: new Date().toISOString(),
                  ...(account && mySide === "payer"
                    ? { from_account_id: account }
                    : {}),
                },
          ),
        },
      );
      // Edits, and the receiver's side, link the account with its own call.
      const settlementId = settlement?.id || saved?.id;
      if (
        settlementId &&
        mySide &&
        (settlement
          ? (settlement.account_id || "") !== account
          : mySide === "receiver" && account)
      )
        await apiFetch(`/api/v1/settlements/${settlementId}/account`, {
          method: "PUT",
          body: JSON.stringify({ account_id: account || null }),
        });
      onDone();
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not record settlement.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      title={settlement ? "Edit settlement" : "Record a settlement"}
      description="Log a payment that already happened. This updates everyone’s balance."
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <Stack gap={4}>
          <Field label="Who paid?">
            {(a) => (
              <Select
                {...a}
                name="from_user"
                value={fromUser}
                onChange={(e) => setFromUser(e.target.value)}
                disabled={Boolean(settlement)}
              >
                {members.map((m) => (
                  <option value={m.id} key={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Who received it?">
            {(a) => (
              <Select
                {...a}
                name="to_user"
                value={toUser}
                onChange={(e) => setToUser(e.target.value)}
                disabled={Boolean(settlement)}
              >
                {members.map((m) => (
                  <option value={m.id} key={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Amount">
            {(a) => (
              <AmountInput
                {...a}
                name="amount"
                currency={group.currency}
                min="0.01"
                required
                defaultValue={
                  settlement
                    ? settlement.amount / 100
                    : first
                      ? first.amount / 100
                      : undefined
                }
                data-autofocus
              />
            )}
          </Field>
          <Field label="Note" optional>
            {(a) => (
              <Input
                {...a}
                name="note"
                defaultValue={settlement?.note}
                placeholder="Bank transfer, cash…"
              />
            )}
          </Field>
          {mySide && accounts.length > 0 && (
            <AccountField
              label={mySide === "payer" ? "Paid from" : "Received into"}
              value={account}
              onChange={setAccount}
              accounts={accounts}
              currency={group.currency}
              hint={
                mySide === "payer"
                  ? "Leaves this account; it is not counted as spending."
                  : "Arrives in this account; it is not counted as income."
              }
            />
          )}
          <FormActions
            error={error}
            primary={
              <Button
                variant="primary"
                type="submit"
                loading={busy}
                data-testid="settlement-submit"
              >
                {settlement ? "Save settlement" : "Record settlement"}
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

function MemberSheet({
  groupId,
  friends,
  members,
  onClose,
  onDone,
}: {
  groupId: string;
  friends: Friend[];
  members: Member[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const eligible = friends.filter(
    (friend) => !members.some((member) => member.id === friend.user_id),
  );
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await apiFetch(`/api/v1/groups/${groupId}/members`, {
        method: "POST",
        body: JSON.stringify({ user_id: d.get("friend_id") }),
      });
      onDone();
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not add member.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      title="Add a group member"
      description="Choose one of your accepted friends to add to this group."
      onClose={onClose}
    >
      {eligible.length ? (
        <form onSubmit={submit}>
          <Stack gap={4}>
            <Field label="Friend">
              {(a) => (
                <Select {...a} name="friend_id" required data-autofocus>
                  {eligible.map((friend) => (
                    <option key={friend.user_id} value={friend.user_id}>
                      {friend.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <FormActions
              error={error}
              primary={
                <Button
                  variant="primary"
                  type="submit"
                  icon={<UserAddOutlined />}
                  loading={busy}
                  data-testid="member-submit"
                >
                  Add member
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
      ) : (
        <EmptyState
          icon={<UserAddOutlined />}
          title="Everyone is already here"
          text="All your accepted friends are in this group. Add more friends first."
          action={<Button href="/friends">Go to Friends</Button>}
        />
      )}
    </Sheet>
  );
}
