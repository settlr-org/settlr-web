"use client";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { LockOutlined, WarningOutlined } from "@ant-design/icons";
import { PageTitle } from "../../../../components/shell/AppShell";
import {
  Amount,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Grid,
  InlineError,
  PageHeader,
  Section,
  Skeleton,
  SkeletonRows,
  Stack,
  Stat,
  useToast,
} from "../../../../components/ui";
import { usePageData } from "../../../../components/usePageData";
import { apiFetch } from "../../../../lib/api";
import {
  buildLedgerQuery,
  CategorySummary,
  LedgerEntry,
  missingRatesText,
  Page,
  Period,
  periodContaining,
} from "../../../../lib/wallet";
import {
  accountMap,
  categoryMap,
  errorText,
  useWalletRefs,
} from "../../../../components/wallet/data";
import { PeriodSelector } from "../../../../components/wallet/PeriodSelector";
import { LedgerTable } from "../../../../components/wallet/LedgerTable";
import { TransactionEditor } from "../../../../components/wallet/TransactionEditor";
import { ItemTile } from "../../../../components/wallet/icons";
import { PlannedPanel } from "../../../../components/wallet/PlannedPanel";
import s from "./page.module.css";

export default function CategoryDetail() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const { refs, reload, error: refsError } = useWalletRefs();
  const [period, setPeriod] = useState<Period>();
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [cursor, setCursor] = useState<string>();
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string>();
  const [reloadKey, setReloadKey] = useState(0);
  const startDay = refs?.settings.month_start_day ?? 1;
  const category = refs?.categories.find((c) => c.id === id);

  useEffect(() => {
    if (refs && !period) setPeriod(periodContaining(new Date(), startDay));
  }, [refs, period, startDay]);

  const summaryQuery = usePageData(
    async () =>
      period
        ? apiFetch<CategorySummary>(
            `/api/v1/categories/${id}/summary${buildLedgerQuery({ period, limit: 30 })}`,
          )
        : undefined,
    [id, period, reloadKey],
    "Could not load this category.",
  );
  const summary = summaryQuery.data;
  useEffect(() => {
    if (!summary) return;
    setEntries(summary.entries ?? []);
    setCursor(summary.next_cursor);
  }, [summary]);

  const loadMore = async () => {
    if (!cursor || !period) return;
    setMore(true);
    try {
      const page = await apiFetch<Page<LedgerEntry>>(
        `/api/v1/ledger${buildLedgerQuery({ period, categories: [id], cursor, limit: 30 })}`,
      );
      setEntries((list) => [...list, ...page.data]);
      setCursor(page.next_cursor);
    } catch (cause) {
      setError(errorText(cause, "Could not load more."));
    } finally {
      setMore(false);
    }
  };

  const changed = (message?: string) => {
    if (message) toast({ message });
    void reload();
    setReloadKey((k) => k + 1);
  };

  const accountsById = useMemo(() => accountMap(refs?.accounts ?? []), [refs]);
  const categoriesById = useMemo(
    () => categoryMap(refs?.categories ?? []),
    [refs],
  );
  const currency = summary?.currency || "NPR";
  const ready = Boolean(refs && period);
  const figure = (node: ReactNode) =>
    summary ? (
      node
    ) : summaryQuery.failure ? (
      <span aria-label="Unavailable">—</span>
    ) : (
      <Skeleton width={120} height={28} />
    );

  return (
    <>
      <PageTitle title={category?.name || "Category"} />
      <PageHeader
        back={{ href: "/wallet/categories", label: "Categories" }}
        eyebrow="Wallet category"
        title={
          category ? (
            <Stack direction="row" gap={2} align="center" as="span">
              <ItemTile icon={category.icon} color={category.color} />
              {category.name}
            </Stack>
          ) : (
            "Category"
          )
        }
        description="Income and spending filed under this category, group shares included."
        actions={
          category && (
            <Badge tone={category.is_system ? "neutral" : "brand"}>
              {category.is_system ? (
                <>
                  <LockOutlined aria-hidden="true" /> Built in
                </>
              ) : (
                "Yours"
              )}
            </Badge>
          )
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

      {summaryQuery.failure && !summary ? (
        <Card>
          <ErrorState
            message={summaryQuery.failure.message}
            retry={
              summaryQuery.failure.kind === "retry"
                ? () => setReloadKey((k) => k + 1)
                : undefined
            }
            back={
              summaryQuery.failure.kind === "missing"
                ? { href: "/wallet/categories", label: "Back to categories" }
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
            <Grid min="200px" gap={3}>
              {[0, 1, 2].map((i) => (
                <Card key={i}>
                  <Stack gap={2}>
                    <Skeleton width="40%" height={14} />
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
          <Grid min="200px" gap={3}>
            <Card as="section" aria-label="Spent in this category">
              <Stat
                label="Spent"
                value={figure(
                  <Amount
                    minor={-Math.abs(summary?.expense ?? 0)}
                    currency={currency}
                    tone="out"
                    sign="always"
                    size="title"
                  />,
                )}
              />
            </Card>
            <Card as="section" aria-label="Income in this category">
              <Stat
                label="Income"
                value={figure(
                  <Amount
                    minor={summary?.income ?? 0}
                    currency={currency}
                    tone="in"
                    sign="always"
                    size="title"
                    hidden={refs!.settings.hide_income}
                  />,
                )}
              />
            </Card>
            <Card as="section" aria-label="Entries in this category">
              <Stat
                label="Entries"
                value={figure(<>{summary?.count ?? 0}</>)}
                hint={
                  (summary?.missing_rates ?? []).length > 0 && (
                    <span className={s.missing}>
                      <WarningOutlined aria-hidden="true" /> No rate for{" "}
                      {missingRatesText(summary?.missing_rates)}
                    </span>
                  )
                }
              />
            </Card>
          </Grid>
          <PlannedPanel
            scope={{ categories: [id] }}
            hideWhenEmpty
            upcoming={summary?.upcoming}
            overdue={summary?.overdue}
            periodEnd={period!.to}
            accounts={refs!.accounts}
            categories={refs!.categories}
            tags={refs!.tags}
            baseCurrency={currency}
            onChanged={changed}
          />
          <Section
            title="Entries"
            meta={summary ? `${summary.count} in this period` : undefined}
          >
            <Card flush>
              {!summary ? (
                <SkeletonRows count={4} />
              ) : entries.length ? (
                <LedgerTable
                  entries={entries}
                  accounts={accountsById}
                  categories={categoriesById}
                  onOpen={(entry) => setEditing(entry.id)}
                  caption="Entries"
                />
              ) : (
                <EmptyState
                  title="No entries"
                  text="Nothing in this category for the period."
                />
              )}
              {cursor && (
                <div className={s.loadMore}>
                  <Button full loading={more} onClick={() => void loadMore()}>
                    Load more
                  </Button>
                </div>
              )}
            </Card>
          </Section>
        </Stack>
      )}

      {editing && refs && (
        <TransactionEditor
          transactionId={editing}
          accounts={refs.accounts}
          categories={refs.categories}
          tags={refs.tags}
          onClose={() => setEditing(undefined)}
          onSaved={(message) => {
            setEditing(undefined);
            changed(message);
          }}
        />
      )}
    </>
  );
}
