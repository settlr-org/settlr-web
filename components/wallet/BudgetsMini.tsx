"use client";
import { useEffect, useState } from "react";
import { PlusOutlined } from "@ant-design/icons";
import {
  Amount,
  Button,
  Card,
  EmptyState,
  formatAmount,
  Progress,
  Section,
  Stack,
} from "../ui";
import { apiFetch } from "../../lib/api";
import { Period } from "../../lib/wallet";
import {
  BudgetList,
  budgetProgress,
  buildBudgetQuery,
} from "../../lib/planning";

/** Compact budget bars for the wallet side column (first four budgets). */
export function BudgetsMini({
  period,
  reloadKey,
}: {
  period: Period;
  reloadKey: number;
}) {
  const [list, setList] = useState<BudgetList>();
  useEffect(() => {
    let cancelled = false;
    apiFetch<BudgetList>(`/api/v1/budgets${buildBudgetQuery(period)}`)
      .then((l) => !cancelled && setList(l))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [period, reloadKey]);

  if (!list) return null;
  const shown = list.data.slice(0, 4);
  const over = list.data.filter((b) => b.spent > b.amount);
  const overBy = over.reduce((sum, b) => sum + (b.spent - b.amount), 0);
  return (
    <Section
      title="Budgets"
      meta={
        list.data.length
          ? over.length
            ? `${over.length} of ${list.data.length} over · ${formatAmount(overBy, list.currency)} over`
            : `${formatAmount(Math.max(list.total_remaining, 0), list.currency)} left this period`
          : undefined
      }
      action={
        <Button size="sm" variant="ghost" href="/wallet/budgets">
          {list.data.length ? "All budgets" : "Set up"}
        </Button>
      }
    >
      <Card>
        {shown.length ? (
          <Stack gap={4}>
            {shown.map((b) => {
              const progress = budgetProgress(b);
              return (
                <Stack key={b.id} gap={1}>
                  <Stack
                    direction="row"
                    justify="space-between"
                    align="baseline"
                    gap={2}
                    wrap
                  >
                    <strong>{b.name}</strong>
                    <span>
                      <Amount
                        minor={b.spent}
                        currency={b.currency}
                        tone={progress.over ? "out" : "neutral"}
                      />{" "}
                      / <Amount minor={b.amount} currency={b.currency} />
                    </span>
                  </Stack>
                  <Progress
                    value={progress.width}
                    max={100}
                    label={`${b.name}: ${progress.percent}% spent`}
                  />
                </Stack>
              );
            })}
          </Stack>
        ) : (
          <EmptyState
            title="No budgets yet"
            action={
              <Button size="sm" icon={<PlusOutlined />} href="/wallet/budgets">
                New budget
              </Button>
            }
          />
        )}
      </Card>
    </Section>
  );
}
