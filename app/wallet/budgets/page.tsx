"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  EditOutlined,
  FundOutlined,
  PlusOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { PageTitle } from "../../../components/shell/AppShell";
import HoverLink from "../../../components/HoverLink";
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
  PageHeader,
  Progress,
  Section,
  Skeleton,
  SkeletonRows,
  Stack,
  Stat,
  useToast,
} from "../../../components/ui";
import { usePageData } from "../../../components/usePageData";
import { apiFetch } from "../../../lib/api";
import {
  missingRatesText,
  moveItem,
  Period,
  periodContaining,
} from "../../../lib/wallet";
import {
  Budget,
  BudgetList,
  budgetProgress,
  buildBudgetQuery,
  daysLeft,
} from "../../../lib/planning";
import {
  accountMap,
  categoryMap,
  errorText,
  useWalletRefs,
  walletWrite,
} from "../../../components/wallet/data";
import { PeriodSelector } from "../../../components/wallet/PeriodSelector";
import { PlanTabs } from "../../../components/wallet/PlanTabs";
import { BudgetFormModal } from "../../../components/wallet/BudgetForm";
import s from "./page.module.css";

export default function BudgetsPage() {
  const toast = useToast();
  const { refs, error: refsError, reload } = useWalletRefs();
  const [period, setPeriod] = useState<Period>();
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Budget | "new" | null>(null);
  const [reordering, setReordering] = useState<Budget[] | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const startDay = refs?.settings.month_start_day ?? 1;

  useEffect(() => {
    if (refs && !period) setPeriod(periodContaining(new Date(), startDay));
  }, [refs, period, startDay]);

  const {
    data: list,
    failure,
    reload: reloadBudgets,
  } = usePageData(
    () =>
      period
        ? apiFetch<BudgetList>(`/api/v1/budgets${buildBudgetQuery(period)}`)
        : Promise.resolve(undefined),
    [period],
    "Could not load budgets.",
  );

  const refresh = useCallback(
    (message?: string) => {
      if (message) toast({ message });
      setError("");
      void reloadBudgets();
    },
    [reloadBudgets, toast],
  );

  const saveOrder = async () => {
    if (!reordering) return;
    setSavingOrder(true);
    try {
      await walletWrite("/api/v1/budgets/reorder", "POST", {
        ids: reordering.map((b) => b.id),
      });
      setReordering(null);
      refresh("Budget order saved.");
    } catch (cause) {
      setError(errorText(cause, "Could not save the order."));
    } finally {
      setSavingOrder(false);
    }
  };

  const categoriesById = useMemo(
    () => categoryMap(refs?.categories ?? []),
    [refs],
  );
  const accountsById = useMemo(() => accountMap(refs?.accounts ?? []), [refs]);
  const now = new Date();
  const currency = list?.currency || "NPR";
  const budgets = reordering ?? list?.data ?? [];
  const overBudgets = (list?.data ?? []).filter((b) => b.spent > b.amount);
  const overBy = overBudgets.reduce((sum, b) => sum + (b.spent - b.amount), 0);
  const totalOver = overBudgets.length > 0;
  const remainingDays =
    period && period.from <= now ? daysLeft(period.to, now) : null;
  const ready = Boolean(refs && period);

  return (
    <>
      <PageTitle title="Budgets" />
      <PageHeader
        title="Budgets"
        description="Spending limits per period — your share of group expenses counts."
        back={{ href: "/wallet", label: "Wallet" }}
        actions={
          <Button
            variant="primary"
            icon={<PlusOutlined />}
            disabled={!refs}
            onClick={() => setEditing("new")}
            data-testid="budgets-create"
          >
            New budget
          </Button>
        }
      >
        <PlanTabs className={s.tabs} />
      </PageHeader>

      {!ready ? (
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
          <div className={s.toolbar}>
            <PeriodSelector
              period={period!}
              startDay={startDay}
              onChange={setPeriod}
            />
            {!reordering && (list?.data.length ?? 0) > 1 && (
              <Button onClick={() => setReordering(list!.data)}>Reorder</Button>
            )}
          </div>

          {error && (
            <InlineError message={error} onDismiss={() => setError("")} />
          )}

          {failure && !list ? (
            <Card>
              <ErrorState
                message={failure.message}
                retry={failure.kind === "retry" ? () => refresh() : undefined}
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
                <InlineError
                  message={failure.message}
                  onDismiss={() => refresh()}
                />
              )}
              <Grid min="200px">
                <Card>
                  <Stat
                    label={
                      (totalOver
                        ? `${overBudgets.length} of ${list?.data.length ?? 0} over budget`
                        : "Left to spend") +
                      (remainingDays !== null && remainingDays > 0
                        ? ` · ${remainingDays} ${remainingDays === 1 ? "day" : "days"} to go`
                        : "")
                    }
                    value={
                      list ? (
                        totalOver ? (
                          <>
                            <Amount
                              minor={overBy}
                              currency={currency}
                              tone="out"
                            />{" "}
                            over
                          </>
                        ) : (
                          <Amount
                            minor={Math.max(list.total_remaining, 0)}
                            currency={currency}
                          />
                        )
                      ) : (
                        <Skeleton width={120} height={28} />
                      )
                    }
                  />
                </Card>
                <Card>
                  <Stat
                    label="Budgeted"
                    value={
                      list ? (
                        <Amount minor={list.total_amount} currency={currency} />
                      ) : (
                        <Skeleton width={120} height={28} />
                      )
                    }
                  />
                </Card>
                <Card>
                  <Stat
                    label="Spent · incl. group shares"
                    value={
                      list ? (
                        <Amount
                          minor={list.total_spent}
                          currency={currency}
                          tone={totalOver ? "out" : "neutral"}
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
                    Some spending is left out: no rate for{" "}
                    {missingRatesText(list?.missing_rates)}.{" "}
                    <HoverLink href="/settings#rates">Add a rate</HoverLink>
                  </span>
                </p>
              )}

              <Section
                title="Your budgets"
                meta="Expenses in the period. Transfers, loans and balance adjustments never count."
              >
                {!list ? (
                  <Card flush>
                    <SkeletonRows count={3} />
                  </Card>
                ) : budgets.length ? (
                  <Stack gap={3}>
                    {budgets.map((b, index) => {
                      const progress = budgetProgress(b);
                      const cats = b.category_ids
                        .map((id) => categoriesById[id])
                        .filter(Boolean);
                      const accts = b.account_ids
                        .map((id) => accountsById[id])
                        .filter(Boolean);
                      return (
                        <Card key={b.id}>
                          <div className={s.budget}>
                            <div className={s.budgetHead}>
                              <h3 className={s.budgetName}>
                                {b.name}
                                {progress.over && (
                                  <Badge tone="negative">Over budget</Badge>
                                )}
                                {progress.state === "near" && (
                                  <Badge tone="warning">Nearly spent</Badge>
                                )}
                              </h3>
                              <span>
                                <Amount
                                  minor={b.spent}
                                  currency={b.currency}
                                  tone={progress.over ? "out" : "neutral"}
                                />{" "}
                                /{" "}
                                <Amount
                                  minor={b.amount}
                                  currency={b.currency}
                                />
                              </span>
                            </div>
                            <Progress
                              value={progress.width}
                              max={100}
                              label={`${b.name}: ${progress.percent}% of the budget spent`}
                            />
                            <p className={s.budgetNote}>
                              {progress.over ? (
                                <>
                                  <Amount
                                    minor={progress.left}
                                    currency={b.currency}
                                    tone="out"
                                  />{" "}
                                  over
                                </>
                              ) : (
                                <>
                                  <Amount
                                    minor={progress.left}
                                    currency={b.currency}
                                  />{" "}
                                  left
                                </>
                              )}
                              {" · "}
                              {progress.percent}% used
                              {(b.missing_rates ?? []).length > 0 && (
                                <>
                                  {" · "}
                                  <WarningOutlined aria-hidden="true" /> no rate
                                  for {missingRatesText(b.missing_rates)}
                                </>
                              )}
                            </p>
                            <div className={s.budgetFoot}>
                              <div className={s.chips}>
                                {cats.length ? (
                                  cats.map((c) => (
                                    <Badge key={c.id} tone="brand">
                                      {c.name}
                                    </Badge>
                                  ))
                                ) : (
                                  <Badge tone="brand">All categories</Badge>
                                )}
                                {accts.length ? (
                                  accts.map((a) => (
                                    <Badge key={a.id}>{a.name}</Badge>
                                  ))
                                ) : (
                                  <Badge>All accounts</Badge>
                                )}
                              </div>
                              {reordering ? (
                                <Stack direction="row" gap={1}>
                                  <IconButton
                                    label={`Move ${b.name} up`}
                                    icon={<ArrowUpOutlined />}
                                    variant="secondary"
                                    size="sm"
                                    disabled={index === 0}
                                    onClick={() =>
                                      setReordering(
                                        moveItem(reordering, index, -1),
                                      )
                                    }
                                  />
                                  <IconButton
                                    label={`Move ${b.name} down`}
                                    icon={<ArrowDownOutlined />}
                                    variant="secondary"
                                    size="sm"
                                    disabled={index === reordering.length - 1}
                                    onClick={() =>
                                      setReordering(
                                        moveItem(reordering, index, 1),
                                      )
                                    }
                                  />
                                </Stack>
                              ) : (
                                <Button
                                  size="sm"
                                  icon={<EditOutlined />}
                                  aria-label={`Edit ${b.name}`}
                                  onClick={() => setEditing(b)}
                                >
                                  Edit
                                </Button>
                              )}
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                    {reordering && (
                      <Stack direction="row" justify="flex-end" gap={2}>
                        <Button onClick={() => setReordering(null)}>
                          Cancel
                        </Button>
                        <Button
                          variant="primary"
                          loading={savingOrder}
                          onClick={() => void saveOrder()}
                        >
                          Save order
                        </Button>
                      </Stack>
                    )}
                  </Stack>
                ) : (
                  <Card>
                    <EmptyState
                      icon={<FundOutlined />}
                      title="No budgets yet"
                      text="Set a limit for food, travel or everything, and see how much is left this period."
                      action={
                        <Button
                          variant="primary"
                          icon={<PlusOutlined />}
                          onClick={() => setEditing("new")}
                        >
                          New budget
                        </Button>
                      }
                    />
                  </Card>
                )}
              </Section>
            </>
          )}
        </Stack>
      )}

      {editing && refs && (
        <BudgetFormModal
          budget={editing === "new" ? undefined : editing}
          accounts={refs.accounts}
          categories={refs.categories}
          baseCurrency={currency}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            setEditing(null);
            refresh(message);
          }}
        />
      )}
    </>
  );
}
