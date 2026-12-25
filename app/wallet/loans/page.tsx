"use client";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircleOutlined,
  PlusOutlined,
  SwapOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { PageTitle } from "../../../components/shell/AppShell";
import HoverLink from "../../../components/HoverLink";
import { useSession } from "../../../components/SessionProvider";
import {
  Amount,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  formatAmount,
  Grid,
  InlineError,
  List,
  ListRow,
  PageHeader,
  Progress,
  Skeleton,
  SkeletonRows,
  Stack,
  Stat,
  Switch,
  Tabs,
} from "../../../components/ui";
import { usePageData } from "../../../components/usePageData";
import { apiFetch } from "../../../lib/api";
import { missingRatesText } from "../../../lib/wallet";
import {
  buildLoanQuery,
  LoanList,
  loanProgress,
  LoanType,
  loanWords,
} from "../../../lib/planning";
import { useWalletRefs } from "../../../components/wallet/data";
import { PlanTabs } from "../../../components/wallet/PlanTabs";
import { LoanFormModal } from "../../../components/wallet/LoanDialogs";
import { ItemTile } from "../../../components/wallet/icons";
import s from "./page.module.css";

const TABS: { id: LoanType; label: string }[] = [
  { id: "LEND", label: "Lent" },
  { id: "BORROW", label: "Borrowed" },
];

export default function LoansPage() {
  const router = useRouter();
  const { user } = useSession();
  const { refs, error: refsError, reload } = useWalletRefs();
  const [tab, setTab] = useState<LoanType>("LEND");
  const [showPaidOff, setShowPaidOff] = useState(false);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const {
    data: list,
    failure,
    reload: reloadLoans,
  } = usePageData(
    () =>
      apiFetch<LoanList>(
        `/api/v1/loans${buildLoanQuery({ includePaidOff: showPaidOff })}`,
      ),
    [showPaidOff],
    "Could not load loans.",
  );

  const refresh = useCallback(() => {
    setError("");
    void reloadLoans();
  }, [reloadLoans]);

  const currency = list?.currency || user?.default_currency || "NPR";
  const loans = (list?.data ?? []).filter((l) => l.type === tab);
  const words = loanWords(tab);

  return (
    <>
      <PageTitle title="Loans" />
      <PageHeader
        title="Loans"
        description="Money you lent or borrowed outside Settlr groups, with every repayment."
        back={{ href: "/wallet", label: "Wallet" }}
        actions={
          <Button
            variant="primary"
            icon={<PlusOutlined />}
            disabled={!refs}
            onClick={() => setCreating(true)}
            data-testid="loans-create"
          >
            New loan
          </Button>
        }
      >
        <PlanTabs className={s.tabs} />
      </PageHeader>

      {!refs ? (
        refsError ? (
          <Card>
            <ErrorState message={refsError} retry={() => void reload()} />
          </Card>
        ) : (
          <Card flush>
            <SkeletonRows count={3} />
          </Card>
        )
      ) : (
        <Stack gap={5}>
          {error && (
            <InlineError message={error} onDismiss={() => setError("")} />
          )}
          {failure && !list ? (
            <Card>
              <ErrorState
                message={failure.message}
                retry={failure.kind === "retry" ? refresh : undefined}
                back={
                  failure.kind === "missing"
                    ? { href: "/wallet", label: "Back to wallet" }
                    : undefined
                }
              />
            </Card>
          ) : (
            <>
              {failure && (
                <InlineError message={failure.message} onDismiss={refresh} />
              )}
              <Grid min="200px">
                <Card>
                  <Stat
                    label="Owed to you"
                    hint="Still to collect on money you lent"
                    value={
                      list ? (
                        <Amount
                          minor={list.lend_remaining}
                          currency={currency}
                          tone="in"
                        />
                      ) : (
                        <Skeleton width={120} height={28} />
                      )
                    }
                  />
                </Card>
                <Card>
                  <Stat
                    label="You owe"
                    hint="Still to repay on money you borrowed"
                    value={
                      list ? (
                        <Amount
                          minor={list.borrow_remaining}
                          currency={currency}
                          tone="out"
                        />
                      ) : (
                        <Skeleton width={120} height={28} />
                      )
                    }
                  />
                </Card>
              </Grid>
              {(list?.missing_rates ?? []).length > 0 && (
                <p className={s.note}>
                  <WarningOutlined aria-hidden="true" />
                  <span>
                    Totals leave out loans without a rate:{" "}
                    {missingRatesText(list?.missing_rates)}.{" "}
                    <HoverLink href="/settings#rates">Add a rate</HoverLink>
                  </span>
                </p>
              )}
              <div className={s.toolbar}>
                <Tabs<LoanType>
                  label="Loans"
                  tabs={TABS}
                  value={tab}
                  onChange={setTab}
                />
                <Switch
                  label="Show paid off"
                  checked={showPaidOff}
                  onChange={setShowPaidOff}
                  data-testid="loans-show-paid-off"
                />
              </div>
              <div role="tabpanel" aria-label={words.kind}>
                {!list ? (
                  <Card flush>
                    <SkeletonRows count={3} />
                  </Card>
                ) : loans.length ? (
                  <Card flush>
                    <List aria-label={`${words.kind} loans`}>
                      {loans.map((loan) => {
                        const progress = loanProgress(loan);
                        return (
                          <li key={loan.id}>
                            <ListRow
                              href={`/wallet/loans/${loan.id}`}
                              leading={
                                <ItemTile icon={loan.icon} color={loan.color} />
                              }
                              title={loan.name}
                              meta={
                                <Stack as="span" gap={1}>
                                  <Progress
                                    value={progress.width}
                                    max={100}
                                    label={`${loan.name}: ${progress.percent}% ${words.paid}`}
                                  />
                                  <span>
                                    {formatAmount(loan.paid, loan.currency)}{" "}
                                    {words.paid} · {progress.percent}%
                                  </span>
                                </Stack>
                              }
                              trailing={
                                <>
                                  <Amount
                                    minor={loan.remaining}
                                    currency={loan.currency}
                                    tone={loan.paid_off ? "neutral" : "auto"}
                                  />
                                  <Badge
                                    tone={
                                      loan.paid_off
                                        ? "positive"
                                        : loan.type === "LEND"
                                          ? "brand"
                                          : "warning"
                                    }
                                  >
                                    {loan.paid_off ? (
                                      <>
                                        <CheckCircleOutlined aria-hidden="true" />{" "}
                                        Paid off
                                      </>
                                    ) : (
                                      words.left
                                    )}
                                  </Badge>
                                </>
                              }
                            />
                          </li>
                        );
                      })}
                    </List>
                  </Card>
                ) : (
                  <Card>
                    <EmptyState
                      icon={<SwapOutlined />}
                      title={
                        tab === "LEND" ? "Nothing lent" : "Nothing borrowed"
                      }
                      text={
                        showPaidOff
                          ? "No loans of this kind yet."
                          : "No open loans of this kind. Paid-off loans are hidden."
                      }
                      action={
                        <Button
                          variant="primary"
                          icon={<PlusOutlined />}
                          onClick={() => setCreating(true)}
                        >
                          New loan
                        </Button>
                      }
                    />
                  </Card>
                )}
              </div>
              <p className={s.footnote}>
                Loans are for people outside Settlr. Balances with friends stay
                on the <HoverLink href="/friends">Friends</HoverLink> tab. Loan
                bookings move account balances but never count as income or
                spending.
              </p>
            </>
          )}
          {creating && (
            <LoanFormModal
              initialType={tab}
              accounts={refs.accounts}
              count={list?.data.length ?? 0}
              baseCurrency={currency}
              onClose={() => setCreating(false)}
              onSaved={(loan) => {
                setCreating(false);
                router.push(`/wallet/loans/${loan.id}`);
              }}
            />
          )}
        </Stack>
      )}
    </>
  );
}
