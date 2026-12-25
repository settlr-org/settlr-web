"use client";
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  DeleteOutlined,
  EditOutlined,
  EllipsisOutlined,
  PlusOutlined,
  SwapOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { PageTitle } from "../../../../components/shell/AppShell";
import {
  Amount,
  Card,
  Button,
  ErrorState,
  Grid,
  IconButton,
  InlineError,
  Menu,
  PageHeader,
  Skeleton,
  SkeletonRows,
  Stack,
  Stat,
  useLink,
  useToast,
} from "../../../../components/ui";
import { usePageData } from "../../../../components/usePageData";
import { apiFetch } from "../../../../lib/api";
import {
  Account,
  AccountSummary,
  buildLedgerQuery,
  missingRatesText,
  Period,
  periodContaining,
  TxnType,
} from "../../../../lib/wallet";
import { useWalletRefs } from "../../../../components/wallet/data";
import { PeriodSelector } from "../../../../components/wallet/PeriodSelector";
import { HistoryPanel } from "../../../../components/wallet/HistoryPanel";
import { TransactionEditor } from "../../../../components/wallet/TransactionEditor";
import {
  AccountFormModal,
  AdjustBalanceModal,
  DeleteAccountModal,
} from "../../../../components/wallet/AccountDialogs";
import { ItemTile } from "../../../../components/wallet/icons";
import { PlannedPanel } from "../../../../components/wallet/PlannedPanel";
import s from "./page.module.css";

type Dialog =
  | { kind: "edit" }
  | { kind: "adjust" }
  | { kind: "delete" }
  | { kind: "txn"; id?: string; type?: TxnType };

export default function AccountDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const Link = useLink();
  const { refs, reload, error: refsError, setError } = useWalletRefs();
  const [period, setPeriod] = useState<Period>();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const startDay = refs?.settings.month_start_day ?? 1;

  useEffect(() => {
    if (refs && !period) setPeriod(periodContaining(new Date(), startDay));
  }, [refs, period, startDay]);

  const accountQuery = usePageData(
    () => apiFetch<Account>(`/api/v1/accounts/${id}`),
    [id, reloadKey],
    "Could not load this account.",
  );
  const account = accountQuery.data;

  // Totals only: the entries list pages through /ledger below.
  const summaryQuery = usePageData(
    async () =>
      period
        ? apiFetch<AccountSummary>(
            `/api/v1/accounts/${id}/summary${buildLedgerQuery({ period, limit: 1 })}`,
          )
        : undefined,
    [id, period, reloadKey],
    "Could not load the summary.",
  );
  const summary = summaryQuery.data;

  const refresh = useCallback(
    async (message?: string) => {
      if (message) toast({ message });
      await reload();
      setReloadKey((k) => k + 1);
    },
    [reload, toast],
  );

  const hidden = refs?.settings.hide_balance ?? false;
  const currency = account?.currency || "NPR";
  const missing = [
    ...new Set([
      ...(account?.missing_rates ?? []),
      ...(summary?.missing_rates ?? []),
    ]),
  ];
  const ready = Boolean(account && refs && period);

  return (
    <>
      <PageTitle title={account?.name || "Account"} />
      <PageHeader
        back={{ href: "/wallet", label: "Wallet" }}
        eyebrow="Wallet account"
        title={account?.name || "Account"}
        description={
          account
            ? `${account.currency}${account.include_in_balance ? "" : " · not in total balance"}${account.archived ? " · archived" : ""}`
            : "Balance, flows and history for one account."
        }
        actions={
          <>
            <Menu
              label="Account actions"
              items={[
                {
                  label: "Transfer",
                  icon: <SwapOutlined />,
                  onSelect: () => setDialog({ kind: "txn", type: "TRANSFER" }),
                },
                {
                  label: "Set balance",
                  onSelect: () => setDialog({ kind: "adjust" }),
                },
                {
                  label: "Edit account",
                  icon: <EditOutlined />,
                  onSelect: () => setDialog({ kind: "edit" }),
                },
                "separator",
                {
                  label: "Delete account",
                  icon: <DeleteOutlined />,
                  danger: true,
                  onSelect: () => setDialog({ kind: "delete" }),
                },
              ]}
              trigger={({ open: _open, ...props }) => (
                <IconButton
                  label="More actions"
                  icon={<EllipsisOutlined />}
                  variant="secondary"
                  disabled={!ready}
                  {...props}
                />
              )}
            />
            <Button
              variant="primary"
              icon={<PlusOutlined />}
              aria-label="Add transaction"
              disabled={!ready}
              onClick={() => setDialog({ kind: "txn", type: "EXPENSE" })}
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

      {accountQuery.failure && !account ? (
        <Card>
          <ErrorState
            message={accountQuery.failure.message}
            retry={
              accountQuery.failure.kind === "retry"
                ? () => void refresh()
                : undefined
            }
            back={
              accountQuery.failure.kind === "missing"
                ? { href: "/wallet", label: "Back to wallet" }
                : undefined
            }
          />
        </Card>
      ) : !ready ? (
        refsError ? (
          <Card>
            <ErrorState message={refsError} retry={() => void reload()} />
          </Card>
        ) : (
          <Stack gap={5}>
            <Card hero>
              <Stack gap={2}>
                <Skeleton width="30%" height={14} />
                <Skeleton width="55%" height={36} />
              </Stack>
            </Card>
            <Card flush>
              <SkeletonRows count={5} />
            </Card>
          </Stack>
        )
      ) : (
        <Stack gap={5}>
          {refsError && (
            <InlineError message={refsError} onDismiss={() => setError("")} />
          )}
          {summaryQuery.failure && !summary && (
            <InlineError
              message={summaryQuery.failure.message}
              onDismiss={() => void summaryQuery.reload()}
            />
          )}
          <Card hero as="section" aria-label="Account balance">
            <Stack gap={2}>
              <span className={s.heroHead}>
                <ItemTile
                  icon={account!.icon}
                  color={account!.color}
                  size="sm"
                />
                Balance
              </span>
              <Amount
                minor={account!.balance}
                currency={currency}
                tone={!hidden && account!.balance < 0 ? "out" : "neutral"}
                sign="auto"
                size="display"
                hidden={hidden}
              />
              {account!.balance_base != null &&
                account!.base_currency !== currency && (
                  <p className={s.heroSub}>
                    ≈{" "}
                    <Amount
                      minor={account!.balance_base}
                      currency={account!.base_currency}
                      sign="auto"
                      hidden={hidden}
                    />
                  </p>
                )}
              {missing.length > 0 && (
                <p className={s.missing}>
                  <WarningOutlined aria-hidden="true" /> Incomplete: no rate for{" "}
                  {missingRatesText(missing)}.{" "}
                  <Link href="/settings#rates">Add a rate</Link>
                </p>
              )}
            </Stack>
          </Card>
          <Grid min="200px" gap={3}>
            <Card as="section" aria-label="Income this period">
              <Stat
                label="Income"
                value={
                  summary ? (
                    <Amount
                      minor={summary.income}
                      currency={currency}
                      tone="in"
                      sign="always"
                      size="title"
                      hidden={refs!.settings.hide_income}
                    />
                  ) : summaryQuery.failure ? (
                    <span aria-label="Unavailable">—</span>
                  ) : (
                    <Skeleton width={140} height={28} />
                  )
                }
                hint={
                  summary && (
                    <>
                      All money in{" "}
                      <Amount minor={summary.inflow} currency={currency} />
                    </>
                  )
                }
              />
            </Card>
            <Card as="section" aria-label="Expense this period">
              <Stat
                label="Expense"
                value={
                  summary ? (
                    <Amount
                      minor={-Math.abs(summary.expense)}
                      currency={currency}
                      tone="out"
                      sign="always"
                      size="title"
                    />
                  ) : summaryQuery.failure ? (
                    <span aria-label="Unavailable">—</span>
                  ) : (
                    <Skeleton width={140} height={28} />
                  )
                }
                hint={
                  summary && (
                    <>
                      All money out{" "}
                      <Amount minor={summary.outflow} currency={currency} />
                    </>
                  )
                }
              />
            </Card>
          </Grid>
          <PlannedPanel
            scope={{ accounts: [account!.id] }}
            hideWhenEmpty
            upcoming={summary?.upcoming}
            overdue={summary?.overdue}
            periodEnd={period!.to}
            accounts={refs!.accounts}
            categories={refs!.categories}
            tags={refs!.tags}
            baseCurrency={account!.base_currency}
            onChanged={(message) => void refresh(message)}
          />
          <HistoryPanel
            title="Entries"
            accounts={refs!.accounts}
            categories={refs!.categories}
            tags={refs!.tags}
            period={period!}
            accountId={account!.id}
            reloadKey={reloadKey}
            onOpen={(entry) => setDialog({ kind: "txn", id: entry.id })}
          />
        </Stack>
      )}

      {ready && dialog?.kind === "txn" && (
        <TransactionEditor
          key={dialog.id ?? "new"}
          transactionId={dialog.id}
          initialType={dialog.type}
          initialAccountId={account!.id}
          accounts={refs!.accounts}
          categories={refs!.categories}
          tags={refs!.tags}
          baseCurrency={account!.base_currency}
          onClose={() => setDialog(null)}
          onSaved={(message) => {
            setDialog(null);
            void refresh(message);
          }}
        />
      )}
      {ready && dialog?.kind === "edit" && (
        <AccountFormModal
          account={account}
          count={refs!.accounts.length}
          baseCurrency={account!.base_currency}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            void refresh("Account saved.");
          }}
        />
      )}
      {ready && dialog?.kind === "adjust" && (
        <AdjustBalanceModal
          account={account!}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            void refresh("Balance updated.");
          }}
        />
      )}
      {ready && dialog?.kind === "delete" && (
        <DeleteAccountModal
          account={account!}
          onClose={() => setDialog(null)}
          onDeleted={() => {
            setDialog(null);
            toast({ message: `Account “${account!.name}” deleted.` });
            router.replace("/wallet");
          }}
        />
      )}
    </>
  );
}
