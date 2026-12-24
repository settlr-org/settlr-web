"use client";
import {
  EyeInvisibleOutlined,
  EyeOutlined,
  PlusOutlined,
  SwapOutlined,
  TeamOutlined,
  WalletOutlined,
} from "@ant-design/icons";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession } from "../../components/SessionProvider";
import { PageTitle } from "../../components/shell/AppShell";
import {
  Amount,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Grid,
  IconButton,
  List,
  ListRow,
  PageHeader,
  Section,
  Skeleton,
  SkeletonRows,
  Stack,
  Stat,
  formatAmount,
  useToast,
} from "../../components/ui";
import { usePageData } from "../../components/usePageData";
import { PlannedPanel } from "../../components/wallet/PlannedPanel";
import { TransactionEditor } from "../../components/wallet/TransactionEditor";
import { useWalletRefs } from "../../components/wallet/data";
import { apiFetch, readApiCache } from "../../lib/api";
import { formatDate } from "../../lib/dates";
import { plural } from "../../lib/format";
import { readShowAdjustments } from "../../lib/prefs";
import { type Balance, type Group } from "../../lib/types";
import {
  buildLedgerQuery,
  entryDirection,
  type LedgerEntry,
  type Overview as WalletOverview,
  type Page,
  periodContaining,
} from "../../lib/wallet";
import {
  type ExpensePrefill,
  type QuickAddKind,
  QuickAddSheet,
} from "./QuickAdd";
import s from "./page.module.css";

const typeLabels: Record<string, string> = {
  TRIP: "Trip",
  HOME: "Home",
  COUPLE: "Couple",
  EVENT: "Event",
  OTHER: "Other",
};

function greeting(name?: string) {
  const hour = new Date().getHours();
  const time =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const first = name?.trim().split(/\s+/)[0];
  return first ? `${time}, ${first}` : time;
}

/** "across 4 groups and 3 friends": /me/balances also counts direct friend ledgers. */
function ledgerCount(groups: Group[], rows: Balance["data"]): string {
  const groupIds = new Set(groups.map((g) => g.id));
  const inGroups = rows.filter((b) => groupIds.has(b.group_id)).length;
  const direct = rows.length - inGroups;
  const g = plural(inGroups, "group");
  return direct ? `${g} and ${plural(direct, "friend")}` : g;
}

export default function Overview() {
  const { user } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const cachedBalance = readApiCache<Balance>("/api/v1/me/balances");
  const cachedGroups = readApiCache<{ data: Group[] }>("/api/v1/groups");
  const { data, loading, failure, reload } = usePageData(
    async () => {
      const [b, g] = await Promise.all([
        apiFetch<Balance>("/api/v1/me/balances"),
        apiFetch<{ data: Group[] }>("/api/v1/groups"),
      ]);
      return { balance: b, groups: g.data };
    },
    [],
    "Unable to load Home.",
    {
      initial:
        cachedBalance && cachedGroups
          ? { balance: cachedBalance, groups: cachedGroups.data }
          : undefined,
    },
  );
  const balance = data?.balance;
  const groups = data?.groups ?? [];
  const [adding, setAdding] = useState<QuickAddKind>();
  const [prefill, setPrefill] = useState<ExpensePrefill>();
  const {
    refs: walletRefs,
    updateSettings,
    reload: reloadWallet,
  } = useWalletRefs();
  const [walletOverview, setWalletOverview] = useState<WalletOverview>();
  const [recent, setRecent] = useState<LedgerEntry[]>();
  const [walletKey, setWalletKey] = useState(0);
  const [editingEntry, setEditingEntry] = useState<string>();
  const startDay = walletRefs?.settings.month_start_day;
  const hideBalance = walletRefs?.settings.hide_balance ?? false;

  useEffect(() => {
    if (startDay === undefined) return;
    let cancelled = false;
    const period = periodContaining(new Date(), startDay);
    Promise.all([
      apiFetch<WalletOverview>(
        `/api/v1/overview${buildLedgerQuery({ period })}`,
      ),
      apiFetch<Page<LedgerEntry>>(
        `/api/v1/ledger${buildLedgerQuery({
          limit: 6,
          hideAdjustments: !readShowAdjustments(),
        })}`,
      ),
    ])
      .then(([o, l]) => {
        if (cancelled) return;
        setWalletOverview(o);
        setRecent(l.data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [startDay, walletKey]);

  useEffect(() => {
    const add = searchParams.get("add");
    if (add !== "1" && add !== "shared") return;
    if (add === "shared") {
      const get = (key: string) => searchParams.get(key) || undefined;
      setPrefill({
        amount: get("amount"),
        description: get("description"),
        currency: get("currency"),
        date: get("date"),
        category: get("category"),
        notes: get("notes"),
        account: get("account"),
      });
    }
    setAdding("expense");
    // Drop the query string at once so a reload does not reopen the sheet.
    router.replace("/overview");
  }, [searchParams, router]);

  const closeAdd = () => {
    setAdding(undefined);
    setPrefill(undefined);
  };
  const refreshWallet = () => {
    void reloadWallet();
    setWalletKey((k) => k + 1);
  };
  const doneAdd = (kind: QuickAddKind) => {
    closeAdd();
    void reload();
    if (kind === "group")
      toast({ message: "Group created. Invite people next." });
    else {
      refreshWallet();
      toast({
        message: kind === "expense" ? "Expense saved." : "Settlement recorded.",
      });
    }
  };

  const net = balance?.summary.net_balance ?? 0;
  const currency = balance?.currency ?? user?.default_currency ?? "NPR";
  const rows = balance?.data ?? [];
  const owedFrom = rows.filter((b) => b.balance > 0);
  const oweTo = rows.filter((b) => b.balance < 0);
  const accounts =
    walletRefs?.accounts.filter((a) => !a.archived && a.include_in_balance) ??
    [];
  const brandNew = !groups.length && walletRefs && !walletRefs.accounts.length;

  return (
    <>
      <PageTitle title="Home" />
      <PageHeader
        eyebrow={greeting(user?.name)}
        title="Home"
        description="Every shared balance, one clear next move."
        actions={
          <>
            <Button
              icon={<SwapOutlined />}
              onClick={() => setAdding("settle")}
              data-testid="home-settle"
            >
              Settle up
            </Button>
            <Button
              variant="primary"
              icon={<PlusOutlined />}
              onClick={() => setAdding("expense")}
              data-testid="home-add-expense"
            >
              Add expense
            </Button>
          </>
        }
      />

      {loading ? (
        <Stack gap={5}>
          <Grid min="220px" gap={4} className={s.summary}>
            <Card tone="band" hero className={s.hero}>
              <Stack gap={3}>
                <Skeleton width={120} height={12} />
                <Skeleton width="60%" height={32} />
                <Skeleton width="80%" height={14} />
              </Stack>
            </Card>
            <Card>
              <Skeleton width="50%" height={14} />
              <Skeleton width="70%" height={24} className={s.mt} />
            </Card>
            <Card>
              <Skeleton width="50%" height={14} />
              <Skeleton width="70%" height={24} className={s.mt} />
            </Card>
          </Grid>
          <Card flush>
            <SkeletonRows count={4} />
          </Card>
        </Stack>
      ) : failure ? (
        <Card>
          <ErrorState
            message={failure.message}
            retry={failure.kind === "retry" ? reload : undefined}
            back={
              failure.kind === "missing"
                ? { href: "/groups", label: "Go to groups" }
                : undefined
            }
          />
        </Card>
      ) : brandNew ? (
        <Card hero>
          <EmptyState
            icon={<WalletOutlined />}
            title="Welcome to Settlr"
            text="Add a cash, bank or card account to track your own money next to your shared ledgers. Use Add expense when you are ready to split costs with a group."
            action={
              <Button variant="primary" icon={<PlusOutlined />} href="/wallet">
                Add an account
              </Button>
            }
          />
        </Card>
      ) : (
        <Stack gap={6}>
          <Grid min="220px" gap={4} className={s.summary}>
            <Card tone="band" hero className={s.hero} aria-label="Net position">
              <Stack gap={2}>
                <span className={s.heroEyebrow}>Net position</span>
                <Amount
                  minor={net}
                  currency={currency}
                  size="display"
                  sign="always"
                  className={s.heroAmount}
                />
                <p className={s.heroText}>
                  {net > 0
                    ? `You are owed ${plural(owedFrom.length, "balance")} across ${ledgerCount(groups, rows)}.`
                    : net < 0
                      ? `You owe on ${plural(oweTo.length, "balance")} across ${ledgerCount(groups, rows)}.`
                      : "All settled — no one owes anything."}
                </p>
              </Stack>
            </Card>
            <Card className={s.owed}>
              <Stat
                label="You are owed"
                value={
                  <Amount
                    minor={balance?.summary.you_are_owed ?? 0}
                    currency={currency}
                    tone="in"
                  />
                }
                hint={
                  owedFrom.length
                    ? `from ${ledgerCount(groups, owedFrom)}`
                    : "No one owes you"
                }
              />
            </Card>
            <Card className={s.owe}>
              <Stat
                label="You owe"
                value={
                  <Amount
                    minor={balance?.summary.you_owe ?? 0}
                    currency={currency}
                    tone="out"
                  />
                }
                hint={
                  oweTo.length
                    ? `to ${ledgerCount(groups, oweTo)}`
                    : "You owe nothing"
                }
              />
            </Card>
            {walletRefs && (
              <Card className={s.wallet} aria-label="Your wallet">
                {!walletRefs.accounts.length ? (
                  <EmptyState
                    icon={<WalletOutlined />}
                    title="Create your first account"
                    text="Add a cash, bank or card account to track your own money next to your shared ledgers."
                    action={
                      <Button icon={<PlusOutlined />} href="/wallet">
                        Add an account
                      </Button>
                    }
                  />
                ) : (
                  <Stack gap={3}>
                    <div className={s.walletHead}>
                      <Stat
                        label={`Wallet · ${plural(accounts.length, "account")}`}
                        value={
                          walletOverview ? (
                            <Amount
                              minor={walletOverview.balance}
                              currency={walletOverview.currency}
                              tone={
                                !hideBalance && walletOverview.balance < 0
                                  ? "out"
                                  : "neutral"
                              }
                              hidden={hideBalance}
                            />
                          ) : (
                            <Skeleton width={140} height={28} />
                          )
                        }
                        hint="Balance across accounts"
                      />
                      <IconButton
                        label={hideBalance ? "Show balance" : "Hide balance"}
                        icon={
                          hideBalance ? (
                            <EyeInvisibleOutlined />
                          ) : (
                            <EyeOutlined />
                          )
                        }
                        aria-pressed={hideBalance}
                        onClick={() =>
                          void updateSettings({ hide_balance: !hideBalance })
                        }
                      />
                    </div>
                    <dl className={s.walletFlows}>
                      <dt>Spent this period</dt>
                      <dd>
                        {walletOverview ? (
                          <Amount
                            minor={-walletOverview.expense}
                            currency={walletOverview.currency}
                            tone="out"
                            sign="always"
                          />
                        ) : (
                          <Skeleton width={90} height={16} />
                        )}
                      </dd>
                      <dt>Income</dt>
                      <dd>
                        {walletOverview ? (
                          <Amount
                            minor={walletOverview.income}
                            currency={walletOverview.currency}
                            tone="in"
                            sign="always"
                            hidden={walletRefs.settings.hide_income}
                          />
                        ) : (
                          <Skeleton width={90} height={16} />
                        )}
                      </dd>
                    </dl>
                    <div>
                      <Button variant="ghost" size="sm" href="/wallet">
                        Open wallet
                      </Button>
                    </div>
                  </Stack>
                )}
              </Card>
            )}
          </Grid>

          {walletRefs && walletOverview && (
            <PlannedPanel
              hideWhenEmpty
              announce
              upcoming={walletOverview.upcoming}
              overdue={walletOverview.overdue}
              periodEnd={new Date(walletOverview.to)}
              accounts={walletRefs.accounts}
              categories={walletRefs.categories}
              tags={walletRefs.tags}
              baseCurrency={walletOverview.currency}
              onChanged={refreshWallet}
            />
          )}

          <Section
            title="Groups"
            meta={plural(groups.length, "group")}
            action={
              <Button variant="ghost" size="sm" href="/groups">
                All groups
              </Button>
            }
          >
            {groups.length ? (
              <Grid min="200px" gap={3}>
                {groups.slice(0, 4).map((g) => {
                  const b = balance?.data.find((x) => x.group_id === g.id);
                  const bal = b?.balance ?? 0;
                  return (
                    <Card
                      key={g.id}
                      href={`/groups/${g.id}`}
                      aria-label={g.name}
                      className={s.group}
                    >
                      <Stack gap={1}>
                        <span className={s.groupCover} aria-hidden>
                          <TeamOutlined />
                        </span>
                        <strong className={s.groupName}>{g.name}</strong>
                        <span className={s.groupMeta}>
                          {typeLabels[g.group_type] ?? g.group_type} ·{" "}
                          {g.currency}
                        </span>
                        <Amount
                          minor={bal}
                          currency={g.currency}
                          tone="auto"
                          sign="always"
                        />
                      </Stack>
                    </Card>
                  );
                })}
              </Grid>
            ) : (
              <Card>
                <EmptyState
                  icon={<TeamOutlined />}
                  title="No groups yet"
                  text="Create your first shared ledger, then invite people and add expenses."
                  action={
                    <Button
                      icon={<PlusOutlined />}
                      onClick={() => setAdding("group")}
                    >
                      Create a group
                    </Button>
                  }
                />
              </Card>
            )}
          </Section>

          {walletRefs && (
            <Section
              title="Recent"
              meta="Wallet entries and your group shares"
              action={
                <Button variant="ghost" size="sm" href="/activity">
                  Activity
                </Button>
              }
            >
              <Card flush>
                {!recent ? (
                  <SkeletonRows count={4} />
                ) : recent.length ? (
                  <List aria-label="Recent transactions">
                    {recent.map((entry) => {
                      const row = describeEntry(entry, walletRefs);
                      return (
                        <li key={`${entry.kind}-${entry.id}`}>
                          <ListRow
                            href={row.href}
                            onClick={
                              row.href || entry.read_only
                                ? undefined
                                : () => setEditingEntry(entry.id)
                            }
                            leading={
                              <span className={s.entryIcon} aria-hidden>
                                {row.icon}
                              </span>
                            }
                            title={row.title}
                            meta={row.meta}
                            trailing={
                              <Amount
                                minor={row.minor}
                                currency={entry.currency}
                                tone={row.dir}
                                sign={row.dir === "neutral" ? "none" : "auto"}
                              />
                            }
                          />
                        </li>
                      );
                    })}
                  </List>
                ) : (
                  <EmptyState
                    icon={<WalletOutlined />}
                    title="Nothing yet"
                    text="Add a transaction or a group expense to see it here."
                    action={
                      <Button
                        icon={<PlusOutlined />}
                        onClick={() => setAdding("expense")}
                      >
                        Add expense
                      </Button>
                    }
                  />
                )}
              </Card>
            </Section>
          )}
        </Stack>
      )}

      {editingEntry && walletRefs && (
        <TransactionEditor
          transactionId={editingEntry}
          accounts={walletRefs.accounts}
          categories={walletRefs.categories}
          tags={walletRefs.tags}
          onClose={() => setEditingEntry(undefined)}
          onSaved={() => {
            setEditingEntry(undefined);
            refreshWallet();
          }}
        />
      )}
      {adding && (
        <QuickAddSheet
          initial={adding}
          groups={groups}
          userId={user?.id || ""}
          prefill={prefill}
          onClose={closeAdd}
          onDone={doneAdd}
        />
      )}
    </>
  );
}

/** One ledger entry as a row: where it opens, what it says, which way the money went. */
function describeEntry(
  entry: LedgerEntry,
  refs: {
    accounts: { id: string; name: string }[];
    categories: { id: string; name: string }[];
  },
) {
  const category = entry.category_id
    ? refs.categories.find((c) => c.id === entry.category_id)
    : undefined;
  const accountName = (id: string | null) =>
    id
      ? (refs.accounts.find((a) => a.id === id)?.name ?? "Deleted account")
      : undefined;
  const from = accountName(entry.account_id);
  const to = accountName(entry.to_account_id);
  const title =
    entry.title ||
    category?.name ||
    (entry.type === "SETTLEMENT"
      ? "Payment"
      : entry.type.charAt(0) + entry.type.slice(1).toLowerCase());
  const where =
    entry.type === "TRANSFER"
      ? `${from ?? "—"} → ${to ?? "—"}`
      : entry.group_name
        ? entry.group_name
        : (from ??
          (entry.kind === "GROUP_EXPENSE" ? "Not from an account" : "—"));
  const what =
    entry.type === "TRANSFER"
      ? "Transfer"
      : entry.type === "SETTLEMENT"
        ? "Payment"
        : (category?.name ?? (entry.source === "LOAN" ? "Loan" : undefined));
  const date = entry.occurred_at ? formatDate(entry.occurred_at) : "Planned";
  const share =
    entry.kind === "GROUP_EXPENSE" && entry.total_amount != null
      ? `your share of ${formatAmount(entry.total_amount, entry.currency)}`
      : undefined;
  const meta = [
    date,
    where,
    what,
    share,
    entry.source === "ADJUSTMENT" && "Adjustment",
  ]
    .filter(Boolean)
    .join(" · ");
  const dir = entryDirection(entry);
  const minor =
    dir === "out"
      ? -Math.abs(entry.amount)
      : dir === "in"
        ? Math.abs(entry.amount)
        : entry.amount;
  // Entries owned elsewhere open their record; the user's own transactions open the editor.
  const href = !entry.read_only
    ? undefined
    : entry.loan_id
      ? `/wallet/loans/${entry.loan_id}`
      : entry.kind === "GROUP_EXPENSE" && entry.expense_id
        ? `/expenses/${entry.expense_id}`
        : entry.group_id
          ? `/groups/${entry.group_id}`
          : undefined;
  const icon =
    entry.kind === "GROUP_EXPENSE" ? (
      <TeamOutlined />
    ) : entry.type === "SETTLEMENT" ? (
      <SwapOutlined />
    ) : (
      <WalletOutlined />
    );
  return { title, meta, dir, minor, href, icon };
}
