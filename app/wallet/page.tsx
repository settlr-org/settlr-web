"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AppstoreOutlined,
  ArrowDownOutlined,
  ArrowUpOutlined,
  BarChartOutlined,
  CalendarOutlined,
  FundOutlined,
  PlusOutlined,
  SwapOutlined,
  TagsOutlined,
  TransactionOutlined,
  WalletOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { PageTitle } from "../../components/shell/AppShell";
import {
  Amount,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  Grid,
  IconButton,
  InlineError,
  List,
  ListRow,
  PageHeader,
  Section,
  Skeleton,
  SkeletonRows,
  Stack,
  useToast,
} from "../../components/ui";
import { usePageData } from "../../components/usePageData";
import { apiFetch } from "../../lib/api";
import {
  Account,
  buildLedgerQuery,
  moveItem,
  Overview,
  Period,
  periodContaining,
  TxnType,
} from "../../lib/wallet";
import {
  errorText,
  useWalletRefs,
  walletWrite,
} from "../../components/wallet/data";
import { WalletSummary } from "../../components/wallet/WalletSummary";
import { PeriodSelector } from "../../components/wallet/PeriodSelector";
import { HistoryPanel } from "../../components/wallet/HistoryPanel";
import { TransactionEditor } from "../../components/wallet/TransactionEditor";
import { AccountFormModal } from "../../components/wallet/AccountDialogs";
import { ItemTile } from "../../components/wallet/icons";
import { PlannedPanel } from "../../components/wallet/PlannedPanel";
import { BudgetsMini } from "../../components/wallet/BudgetsMini";
import s from "./page.module.css";

type EditorState = { id?: string; type?: TxnType; accountId?: string };

export default function WalletPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const { refs, error, setError, reload, updateSettings } = useWalletRefs();
  const [period, setPeriod] = useState<Period>();
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [newAccount, setNewAccount] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [reordering, setReordering] = useState<Account[] | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const startDay = refs?.settings.month_start_day ?? 1;
  useEffect(() => {
    if (refs && !period) setPeriod(periodContaining(new Date(), startDay));
  }, [refs, period, startDay]);

  const totals = usePageData(
    async () =>
      period
        ? apiFetch<Overview>(`/api/v1/overview${buildLedgerQuery({ period })}`)
        : undefined,
    [period, reloadKey],
    "Could not load totals.",
  );
  const overview = totals.data;

  // ?add=expense|income|transfer[&account=id] opens the editor (used by quick actions).
  useEffect(() => {
    const add = searchParams.get("add");
    if (!add || !refs) return;
    const type = add.toUpperCase();
    setEditor({
      type: (["INCOME", "EXPENSE", "TRANSFER"].includes(type)
        ? type
        : "EXPENSE") as TxnType,
      accountId: searchParams.get("account") || undefined,
    });
    router.replace("/wallet");
  }, [searchParams, refs, router]);

  const refresh = useCallback(
    async (message?: string) => {
      if (message) toast({ message });
      await reload();
      setReloadKey((k) => k + 1);
    },
    [reload, toast],
  );

  const saveOrder = async () => {
    if (!reordering) return;
    setSavingOrder(true);
    try {
      await walletWrite("/api/v1/accounts/reorder", "POST", {
        ids: reordering.map((a) => a.id),
      });
      setReordering(null);
      await refresh("Account order saved.");
    } catch (cause) {
      setError(errorText(cause, "Could not save the order."));
    } finally {
      setSavingOrder(false);
    }
  };

  const accounts = refs?.accounts ?? [];
  const active = accounts.filter((a) => !a.archived);
  const archived = accounts.filter((a) => a.archived);
  const hidden = refs?.settings.hide_balance ?? false;
  const listed = reordering ?? (showArchived ? accounts : active);

  const accountMeta = (a: Account) =>
    [
      a.currency,
      a.is_default ? "default" : "",
      a.include_in_balance ? "" : "not in total",
      a.archived ? "archived" : "",
    ]
      .filter(Boolean)
      .join(" · ");

  const accountBody = (a: Account) => (
    <>
      <div className={s.accountBody}>
        <ItemTile icon={a.icon} color={a.color} />
        <span className={s.accountText}>
          <span className={s.accountName}>{a.name}</span>
          <span className={s.accountMeta}>{accountMeta(a)}</span>
        </span>
      </div>
      <div className={s.accountBalance}>
        <Amount
          minor={a.balance}
          currency={a.currency}
          tone={!hidden && a.balance < 0 ? "out" : "neutral"}
          sign="auto"
          hidden={hidden}
        />
        {(a.missing_rates ?? []).length > 0 && (
          <WarningOutlined
            className={s.warn}
            aria-label="Incomplete: an exchange rate is missing"
            title="Incomplete: an exchange rate is missing"
          />
        )}
      </div>
    </>
  );

  return (
    <>
      <PageTitle title="Wallet" />
      <PageHeader
        title="Wallet"
        description="Your accounts, with group shares and settlements already counted."
        actions={
          <>
            <Button
              icon={<SwapOutlined />}
              disabled={!refs}
              onClick={() => setEditor({ type: "TRANSFER" })}
            >
              Transfer
            </Button>
            <Button
              variant="primary"
              icon={<PlusOutlined />}
              aria-label="Add transaction"
              disabled={!refs}
              onClick={() => setEditor({ type: "EXPENSE" })}
              data-testid="wallet-add"
            >
              Add transaction
            </Button>
          </>
        }
      >
        {period && (
          <PeriodSelector
            period={period}
            startDay={startDay}
            onChange={setPeriod}
          />
        )}
      </PageHeader>

      {!refs || !period ? (
        error ? (
          <Card>
            <ErrorState message={error} retry={() => void reload()} />
          </Card>
        ) : (
          <Stack gap={5}>
            <Grid min="200px" gap={3}>
              {[0, 1, 2].map((i) => (
                <Card key={i}>
                  <Stack gap={2}>
                    <Skeleton width="50%" height={14} />
                    <Skeleton width="70%" height={28} />
                  </Stack>
                </Card>
              ))}
            </Grid>
            <Card flush>
              <SkeletonRows count={5} />
            </Card>
          </Stack>
        )
      ) : (
        <Stack gap={5}>
          {error && (
            <InlineError message={error} onDismiss={() => setError("")} />
          )}
          <WalletSummary
            overview={overview}
            unavailable={Boolean(totals.failure) && !overview}
            settings={refs.settings}
            accountCount={active.filter((a) => a.include_in_balance).length}
            onToggleHidden={() =>
              void updateSettings({ hide_balance: !hidden })
            }
          />
          {totals.failure && !overview && (
            <InlineError
              message={totals.failure.message}
              onDismiss={() => void totals.reload()}
            />
          )}

          <Section
            title="Accounts"
            meta={`${active.length} active${archived.length ? ` · ${archived.length} archived` : ""}`}
            action={
              reordering ? undefined : (
                <Stack direction="row" gap={1}>
                  {accounts.length > 1 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setReordering(active)}
                    >
                      Reorder
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<PlusOutlined />}
                    onClick={() => setNewAccount(true)}
                  >
                    New account
                  </Button>
                </Stack>
              )
            }
          >
            {listed.length ? (
              <Grid min="220px" gap={3}>
                {listed.map((a, index) =>
                  reordering ? (
                    <Card key={a.id} className={s.accountCard}>
                      {accountBody(a)}
                      <Stack
                        direction="row"
                        gap={1}
                        justify="flex-end"
                        className={s.footer}
                      >
                        <IconButton
                          label={`Move ${a.name} up`}
                          icon={<ArrowUpOutlined />}
                          variant="secondary"
                          size="sm"
                          disabled={index === 0}
                          onClick={() =>
                            setReordering(moveItem(reordering, index, -1))
                          }
                        />
                        <IconButton
                          label={`Move ${a.name} down`}
                          icon={<ArrowDownOutlined />}
                          variant="secondary"
                          size="sm"
                          disabled={index === reordering.length - 1}
                          onClick={() =>
                            setReordering(moveItem(reordering, index, 1))
                          }
                        />
                      </Stack>
                    </Card>
                  ) : (
                    <Card
                      key={a.id}
                      href={`/wallet/accounts/${a.id}`}
                      className={s.accountCard}
                    >
                      {accountBody(a)}
                    </Card>
                  ),
                )}
              </Grid>
            ) : (
              <Card>
                <EmptyState
                  icon={<WalletOutlined />}
                  title="No accounts yet"
                  text="Add your bank, cash or e-wallet to start tracking balances."
                  action={
                    <Button
                      variant="primary"
                      icon={<PlusOutlined />}
                      onClick={() => setNewAccount(true)}
                    >
                      New account
                    </Button>
                  }
                />
              </Card>
            )}
            {reordering ? (
              <div className={s.footer}>
                <Button onClick={() => setReordering(null)}>Cancel</Button>
                <Button
                  variant="primary"
                  loading={savingOrder}
                  onClick={() => void saveOrder()}
                >
                  Save order
                </Button>
              </div>
            ) : (
              archived.length > 0 && (
                <div className={s.footer}>
                  <Chip
                    selected={showArchived}
                    onClick={() => setShowArchived((v) => !v)}
                  >
                    {showArchived ? "Hide archived" : "Show archived"}
                  </Chip>
                </div>
              )
            )}
          </Section>

          <div className={s.columns}>
            <div className={s.column}>
              <PlannedPanel
                upcoming={overview?.upcoming}
                overdue={overview?.overdue}
                periodEnd={period.to}
                accounts={accounts}
                categories={refs.categories}
                tags={refs.tags}
                baseCurrency={overview?.currency || "NPR"}
                onChanged={(message) => void refresh(message)}
              />
              <HistoryPanel
                accounts={accounts}
                categories={refs.categories}
                tags={refs.tags}
                period={period}
                reloadKey={reloadKey}
                onOpen={(entry) => setEditor({ id: entry.id })}
              />
            </div>
            <div className={s.column}>
              <BudgetsMini period={period} reloadKey={reloadKey} />
              <Section title="Plan & organise">
                <Card flush>
                  <List aria-label="Plan and organise">
                    <li>
                      <ListRow
                        href="/wallet/budgets"
                        leading={
                          <span className={s.linkIcon} aria-hidden>
                            <FundOutlined />
                          </span>
                        }
                        title="Budgets"
                        meta="Limits per category and account"
                      />
                    </li>
                    <li>
                      <ListRow
                        href="/wallet/planned"
                        leading={
                          <span className={s.linkIcon} aria-hidden>
                            <CalendarOutlined />
                          </span>
                        }
                        title="Planned payments"
                        meta="Rent, salary, subscriptions"
                      />
                    </li>
                    <li>
                      <ListRow
                        href="/wallet/loans"
                        leading={
                          <span className={s.linkIcon} aria-hidden>
                            <TransactionOutlined />
                          </span>
                        }
                        title="Loans"
                        meta="Money lent or borrowed outside groups"
                      />
                    </li>
                    <li>
                      <ListRow
                        href="/wallet/categories"
                        leading={
                          <span className={s.linkIcon} aria-hidden>
                            <AppstoreOutlined />
                          </span>
                        }
                        title="Categories"
                        meta="What you file money under"
                      />
                    </li>
                    <li>
                      <ListRow
                        href="/wallet/tags"
                        leading={
                          <span className={s.linkIcon} aria-hidden>
                            <TagsOutlined />
                          </span>
                        }
                        title="Tags"
                        meta="Labels across accounts and categories"
                      />
                    </li>
                    <li>
                      <ListRow
                        href="/wallet/reports"
                        leading={
                          <span className={s.linkIcon} aria-hidden>
                            <BarChartOutlined />
                          </span>
                        }
                        title="Reports"
                        meta="Charts, filters and CSV export"
                      />
                    </li>
                  </List>
                </Card>
              </Section>
            </div>
          </div>
        </Stack>
      )}

      {editor && refs && (
        <TransactionEditor
          key={editor.id ?? "new"}
          transactionId={editor.id}
          initialType={editor.type}
          initialAccountId={editor.accountId}
          accounts={accounts}
          categories={refs.categories}
          tags={refs.tags}
          baseCurrency={overview?.currency}
          onClose={() => setEditor(null)}
          onSaved={(message) => {
            setEditor(null);
            void refresh(message);
          }}
        />
      )}
      {newAccount && (
        <AccountFormModal
          count={accounts.length}
          baseCurrency={overview?.currency || "NPR"}
          onClose={() => setNewAccount(false)}
          onSaved={(a) => {
            setNewAccount(false);
            void refresh(`Account “${a.name}” created.`);
          }}
        />
      )}
    </>
  );
}
