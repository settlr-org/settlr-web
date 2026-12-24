"use client";
import { useCallback, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  DeleteOutlined,
  EditOutlined,
  MoreOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { PageTitle } from "../../../../components/shell/AppShell";
import {
  Amount,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Grid,
  IconButton,
  InlineError,
  List,
  ListRow,
  Menu,
  PageHeader,
  Progress,
  Section,
  Skeleton,
  SkeletonRows,
  Stack,
  Stat,
  useConfirm,
  useToast,
} from "../../../../components/ui";
import { usePageData } from "../../../../components/usePageData";
import { apiFetch } from "../../../../lib/api";
import { formatMoney } from "../../../../lib/wallet";
import {
  Loan,
  LoanRecord,
  LoanRecordType,
  loanProgress,
  loanWords,
} from "../../../../lib/planning";
import {
  accountMap,
  errorText,
  useWalletRefs,
  walletWrite,
} from "../../../../components/wallet/data";
import {
  LoanFormModal,
  LoanRecordModal,
} from "../../../../components/wallet/LoanDialogs";
import { ItemTile } from "../../../../components/wallet/icons";
import { formatDate } from "../../../../lib/dates";
import { plural } from "../../../../lib/format";
import s from "./page.module.css";

type Dialog =
  | { kind: "edit" }
  | { kind: "record"; record?: LoanRecord; type?: LoanRecordType };

const longDate = (iso: string) => formatDate(iso);

export default function LoanDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const { refs, error: refsError, reload } = useWalletRefs();
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const {
    data,
    loading,
    failure,
    reload: reloadLoan,
  } = usePageData(
    async () => {
      const [loan, r] = await Promise.all([
        apiFetch<Loan>(`/api/v1/loans/${id}`),
        apiFetch<{ data: LoanRecord[] }>(`/api/v1/loans/${id}/records`),
      ]);
      return {
        loan,
        records: [...r.data].sort(
          (a, b) =>
            new Date(b.occurred_at).getTime() -
            new Date(a.occurred_at).getTime(),
        ),
      };
    },
    [id],
    "Could not load this loan.",
  );
  const loan = data?.loan;
  const records = data?.records;

  const refresh = useCallback(
    (message?: string) => {
      if (message) toast({ message });
      setError("");
      void reloadLoan();
      void reload();
    },
    [reload, reloadLoan, toast],
  );

  const removeLoan = async () => {
    if (!loan) return;
    const ok = await confirm({
      title: `Delete “${loan.name}”?`,
      description:
        "The loan, its records and their account bookings are removed. Account balances update at once.",
      confirmLabel: "Delete loan",
      danger: true,
    });
    if (!ok) return;
    try {
      await walletWrite(`/api/v1/loans/${loan.id}`, "DELETE");
      router.replace("/wallet/loans");
    } catch (cause) {
      setError(errorText(cause, "Could not delete the loan."));
    }
  };

  const words = loanWords(loan?.type ?? "LEND");
  const progress = loan ? loanProgress(loan) : undefined;
  const accountsById = accountMap(refs?.accounts ?? []);
  const accountName = (accountId: string | null) =>
    accountId
      ? (accountsById[accountId]?.name ?? "Deleted account")
      : "No account";
  const ready = Boolean(loan && records && refs && progress);

  return (
    <>
      <PageTitle title={loan?.name || "Loan"} />
      <PageHeader
        title={loan?.name || "Loan"}
        eyebrow={loan ? `Wallet · ${words.kind}` : "Wallet · Loan"}
        description={
          loan
            ? `${words.kind} ${formatMoney(loan.amount, loan.currency)} on ${longDate(loan.occurred_at)}${loan.note ? ` · ${loan.note}` : ""}`
            : "A loan and its repayments."
        }
        back={{ href: "/wallet/loans", label: "Loans" }}
        actions={
          <>
            <Button
              variant="primary"
              icon={<PlusOutlined />}
              disabled={!ready}
              onClick={() => setDialog({ kind: "record", type: "DECREASE" })}
              data-testid="loan-add-record"
            >
              Add record
            </Button>
            {ready && (
              <Menu
                label="Loan actions"
                items={[
                  {
                    label: words.increase,
                    icon: <PlusOutlined />,
                    onSelect: () =>
                      setDialog({ kind: "record", type: "INCREASE" }),
                  },
                  {
                    label: "Edit",
                    icon: <EditOutlined />,
                    onSelect: () => setDialog({ kind: "edit" }),
                  },
                  "separator",
                  {
                    label: "Delete",
                    icon: <DeleteOutlined />,
                    danger: true,
                    onSelect: () => void removeLoan(),
                  },
                ]}
                trigger={({ open: _open, ...props }) => (
                  <IconButton
                    label="More actions"
                    icon={<MoreOutlined />}
                    variant="secondary"
                    {...props}
                  />
                )}
              />
            )}
          </>
        }
      />

      {failure && !loan ? (
        <Card>
          <ErrorState
            message={failure.message}
            retry={failure.kind === "retry" ? () => refresh() : undefined}
            back={
              failure.kind === "missing"
                ? { href: "/wallet/loans", label: "Back to loans" }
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
              <Stack gap={3}>
                <Skeleton width="40%" height={16} />
                <Skeleton width="60%" height={32} />
                <Skeleton height={8} />
              </Stack>
            </Card>
            <Card flush>
              <SkeletonRows count={3} />
            </Card>
          </Stack>
        )
      ) : (
        <Stack gap={5}>
          {error && (
            <InlineError message={error} onDismiss={() => setError("")} />
          )}
          {failure && !loading && (
            <InlineError
              message={failure.message}
              onDismiss={() => refresh()}
            />
          )}
          <Card hero>
            <div className={s.hero}>
              <div className={s.heroHead}>
                <ItemTile icon={loan!.icon} color={loan!.color} />
                <span className={s.heroLabel}>
                  {loan!.paid_off ? "Paid off" : words.remaining}
                </span>
                <Badge
                  tone={
                    loan!.paid_off
                      ? "positive"
                      : loan!.type === "LEND"
                        ? "brand"
                        : "warning"
                  }
                >
                  {loan!.paid_off ? "Paid off" : words.kind}
                </Badge>
              </div>
              <Amount
                minor={loan!.remaining}
                currency={loan!.currency}
                size="display"
              />
              <Progress
                value={progress!.width}
                max={100}
                label={`${progress!.percent}% ${words.paid}`}
              />
              <p className={s.heroSub}>
                {progress!.percent}% {words.paid}
              </p>
            </div>
          </Card>
          <Grid min="200px">
            <Card>
              <Stat
                label={`Total ${words.kind.toLowerCase()}`}
                hint="Initial amount plus increases"
                value={<Amount minor={loan!.total} currency={loan!.currency} />}
              />
            </Card>
            <Card>
              <Stat
                label={loan!.type === "LEND" ? "Paid back" : "Repaid"}
                hint={plural(loan!.records_count, "record")}
                value={
                  <Amount
                    minor={loan!.paid}
                    currency={loan!.currency}
                    tone="in"
                  />
                }
              />
            </Card>
          </Grid>
          <Section
            title="Records"
            meta="Repayments and changes, newest first"
            action={
              <Button
                size="sm"
                variant="ghost"
                icon={<PlusOutlined />}
                onClick={() => setDialog({ kind: "record", type: "DECREASE" })}
              >
                {words.decrease}
              </Button>
            }
          >
            <Card flush>
              <List aria-label="Records">
                {records!.map((r) => {
                  const decrease = r.type === "DECREASE";
                  // Cash direction from the user's side: a repayment of money
                  // they lent comes in; borrowing more comes in too.
                  const moneyIn = (loan!.type === "LEND") === decrease;
                  return (
                    <li key={r.id}>
                      <ListRow
                        onClick={() => setDialog({ kind: "record", record: r })}
                        aria-label={`Edit record: ${decrease ? words.decrease : words.increase}, ${longDate(r.occurred_at)}`}
                        chevron
                        title={decrease ? words.decrease : words.increase}
                        meta={`${longDate(r.occurred_at)} · ${accountName(r.account_id)}${r.note ? ` · ${r.note}` : ""}`}
                        trailing={
                          <Amount
                            minor={moneyIn ? r.amount : -r.amount}
                            currency={loan!.currency}
                            tone={moneyIn ? "in" : "out"}
                            sign="always"
                          />
                        }
                      />
                    </li>
                  );
                })}
                <li>
                  <ListRow
                    title="Initial amount"
                    meta={`${longDate(loan!.occurred_at)} · ${accountName(loan!.account_id)}`}
                    trailing={
                      <Amount minor={loan!.amount} currency={loan!.currency} />
                    }
                  />
                </li>
              </List>
              {!records!.length && (
                <EmptyState
                  title="No records yet"
                  text={`Add a record each time money is ${loan!.type === "LEND" ? "paid back to you" : "repaid"}.`}
                />
              )}
            </Card>
          </Section>
          {dialog?.kind === "edit" && (
            <LoanFormModal
              loan={loan}
              accounts={refs!.accounts}
              count={0}
              baseCurrency={loan!.currency}
              onClose={() => setDialog(null)}
              onSaved={() => {
                setDialog(null);
                refresh("Loan saved.");
              }}
            />
          )}
          {dialog?.kind === "record" && (
            <LoanRecordModal
              loan={loan!}
              record={dialog.record}
              initialType={dialog.type}
              accounts={refs!.accounts}
              onClose={() => setDialog(null)}
              onSaved={(message) => {
                setDialog(null);
                refresh(message);
              }}
            />
          )}
        </Stack>
      )}
    </>
  );
}
