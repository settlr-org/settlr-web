"use client";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CloseOutlined,
  DownloadOutlined,
  FilterOutlined,
} from "@ant-design/icons";
import { PageTitle } from "../../../components/shell/AppShell";
import HoverLink from "../../../components/HoverLink";
import {
  Amount,
  Button,
  Card,
  ChipRow,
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
} from "../../../components/ui";
import { usePageData } from "../../../components/usePageData";
import { PeriodSelector } from "../../../components/wallet/PeriodSelector";
import { LedgerTable } from "../../../components/wallet/LedgerTable";
import { TransactionEditor } from "../../../components/wallet/TransactionEditor";
import { CategoryDonut } from "../../../components/wallet/reports/CategoryDonut";
import { TrendChart } from "../../../components/wallet/reports/TrendChart";
import { FilterSheet } from "../../../components/wallet/reports/FilterSheet";
import {
  ByAccount,
  ByAccountTable,
} from "../../../components/wallet/reports/ByAccountTable";
import {
  accountMap,
  categoryMap,
  errorText,
  useWalletRefs,
} from "../../../components/wallet/data";
import { useSession } from "../../../components/SessionProvider";
import { apiDownload, apiFetch, ApiError } from "../../../lib/api";
import { plural } from "../../../lib/format";
import {
  activeFilters,
  apiFilterParams,
  Bucket,
  CategoryRow,
  chooseBucket,
  clearFilters,
  coarser,
  filtersPeriod,
  groupSlices,
  parseFilters,
  periodDates,
  PRESETS,
  presetPeriod,
  removeFilter,
  ReportFilters,
  serializeFilters,
  Slice,
  TrendBucket,
} from "../../../lib/reports";
import {
  LedgerEntry,
  missingRatesText,
  Page,
  Period,
} from "../../../lib/wallet";
import s from "./page.module.css";

type Report = {
  currency: string;
  income: number;
  expense: number;
  net: number;
  transfers_in: number;
  transfers_out: number;
  count: number;
  treat_transfers_as_flow: boolean;
  missing_rates?: string[];
  by_category: CategoryRow[];
  by_account: ByAccount[];
};
type Trend = { buckets: TrendBucket[]; bucket: Bucket };

function ReportsView() {
  const router = useRouter();
  const params = useSearchParams();
  const { refs, error: refsError, reload } = useWalletRefs();
  const { user } = useSession();
  const search = params.toString();
  const filters = useMemo(
    () => parseFilters(new URLSearchParams(search)),
    [search],
  );
  const startDay = refs?.settings.month_start_day ?? 1;
  const period = useMemo(
    () => filtersPeriod(filters, startDay),
    [filters, startDay],
  );

  const setFilters = useCallback(
    (next: ReportFilters) => {
      const qs = serializeFilters(next).toString();
      router.replace(qs ? `/wallet/reports?${qs}` : "/wallet/reports", {
        scroll: false,
      });
    },
    [router],
  );
  const setPeriod = (p: Period) =>
    setFilters({ ...filters, ...periodDates(p) });

  const apiQuery = useMemo(
    () => apiFilterParams(filters, period).toString(),
    [filters, period],
  );
  const bucket: Bucket = filters.bucket ?? chooseBucket(period);

  const [trend, setTrend] = useState<Trend>();
  const [trendError, setTrendError] = useState("");
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [cursor, setCursor] = useState<string>();
  const [entriesError, setEntriesError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [editing, setEditing] = useState<string>();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  // Totals + category breakdown.
  const {
    data: report,
    failure,
    reload: reloadReport,
  } = usePageData(
    () =>
      apiFetch<Report>(
        `/api/v1/reports?${apiQuery}&breakdown=${filters.breakdown}`,
      ),
    [apiQuery, filters.breakdown],
    "Could not load the report.",
  );
  const retry = useCallback(() => {
    void reloadReport();
    setReloadKey((k) => k + 1);
  }, [reloadReport]);

  // Trend: fall back to a coarser bucket when the range has too many buckets.
  useEffect(() => {
    let cancelled = false;
    setTrendError("");
    const run = async (b: Bucket): Promise<void> => {
      try {
        const t = await apiFetch<{ buckets: TrendBucket[] }>(
          `/api/v1/reports/trend?${apiQuery}&bucket=${b}`,
        );
        if (!cancelled) setTrend({ buckets: t.buckets ?? [], bucket: b });
      } catch (x) {
        const next = coarser(b);
        if (x instanceof ApiError && x.status === 422 && next) return run(next);
        if (!cancelled)
          setTrendError(errorText(x, "Could not load the chart."));
      }
    };
    void run(bucket);
    return () => {
      cancelled = true;
    };
  }, [apiQuery, bucket, reloadKey]);

  // Matching entries: same filters as the report.
  useEffect(() => {
    let cancelled = false;
    setEntriesError("");
    apiFetch<Page<LedgerEntry>>(`/api/v1/ledger?${apiQuery}&limit=30`)
      .then((page) => {
        if (cancelled) return;
        setEntries(page.data);
        setCursor(page.next_cursor);
      })
      .catch(
        (x) =>
          !cancelled &&
          setEntriesError(errorText(x, "Could not load entries.")),
      );
    return () => {
      cancelled = true;
    };
  }, [apiQuery, reloadKey]);

  const loadMore = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const page = await apiFetch<Page<LedgerEntry>>(
        `/api/v1/ledger?${apiQuery}&limit=30&cursor=${encodeURIComponent(cursor)}`,
      );
      setEntries((list) => [...list, ...page.data]);
      setCursor(page.next_cursor);
    } catch (x) {
      setEntriesError(errorText(x, "Could not load more."));
    } finally {
      setLoadingMore(false);
    }
  };

  const exportCsv = async () => {
    setExporting(true);
    setExportError("");
    const d = periodDates(period);
    try {
      await apiDownload(
        `/api/v1/reports/export.csv?${apiQuery}`,
        `settlr-report-${d.from}-${d.to}.csv`,
      );
    } catch (x) {
      setExportError(errorText(x, "Could not export the report."));
    } finally {
      setExporting(false);
    }
  };

  const drill = (slice: Slice) =>
    setFilters({
      ...filters,
      categories: Array.from(new Set([...filters.categories, ...slice.ids])),
    });

  const accounts = refs?.accounts ?? [];
  const accountsById = useMemo(() => accountMap(accounts), [accounts]);
  const categoriesById = useMemo(
    () => categoryMap(refs?.categories ?? []),
    [refs],
  );
  const names = useMemo(
    () => ({
      accounts: Object.fromEntries(accounts.map((a) => [a.id, a.name])),
      categories: Object.fromEntries(
        (refs?.categories ?? []).map((c) => [c.id, c.name]),
      ),
      tags: Object.fromEntries((refs?.tags ?? []).map((t) => [t.id, t.name])),
    }),
    [accounts, refs],
  );
  const chips = activeFilters(filters, names);
  const slices = useMemo(
    () => groupSlices(report?.by_category ?? []),
    [report],
  );
  const currency = report?.currency ?? "NPR";
  const total =
    filters.breakdown === "income"
      ? (report?.income ?? 0)
      : (report?.expense ?? 0);
  const hidden = refs?.settings.hide_balance ?? false;
  const missing = report?.missing_rates ?? [];

  return (
    <>
      <PageTitle title="Reports" />
      <PageHeader
        title="Reports"
        description="Where your money came from and where it went."
        back={{ href: "/wallet", label: "Wallet" }}
        actions={
          <>
            <Button
              icon={<FilterOutlined />}
              disabled={!refs}
              onClick={() => setSheet(true)}
              data-testid="reports-filters"
            >
              Filters{chips.length ? ` (${chips.length})` : ""}
            </Button>
            <Button
              variant="primary"
              icon={<DownloadOutlined />}
              onClick={() => void exportCsv()}
              loading={exporting}
              aria-label="Export CSV"
              data-testid="reports-export"
            >
              {exporting ? "Preparing…" : "Export CSV"}
            </Button>
          </>
        }
      />

      {refsError && !refs ? (
        <Card>
          <ErrorState message={refsError} retry={() => void reload()} />
        </Card>
      ) : !refs ? (
        <Stack gap={5}>
          <Grid min="200px">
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
            <SkeletonRows count={4} />
          </Card>
        </Stack>
      ) : (
        <Stack gap={5}>
          <div className={s.toolbar}>
            <PeriodSelector
              period={period}
              startDay={startDay}
              onChange={setPeriod}
            />
            <ChipRow label="Quick ranges">
              {PRESETS.map((p) => (
                <Button
                  key={p.key}
                  size="sm"
                  onClick={() => setPeriod(presetPeriod(p.key, startDay))}
                >
                  {p.label}
                </Button>
              ))}
            </ChipRow>
          </div>
          {chips.length > 0 && (
            <ChipRow label="Active filters">
              {chips.map((c) => (
                <Button
                  key={c.key}
                  size="sm"
                  variant="ghost"
                  icon={<CloseOutlined aria-hidden="true" />}
                  onClick={() => setFilters(removeFilter(filters, c.key))}
                  aria-label={`Remove filter ${c.label}`}
                >
                  {c.label}
                </Button>
              ))}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setFilters(clearFilters(filters))}
              >
                Clear all
              </Button>
            </ChipRow>
          )}
          {exportError && (
            <InlineError
              message={exportError}
              onDismiss={() => setExportError("")}
            />
          )}
          {failure && !report ? (
            <Card>
              <ErrorState
                message={failure.message}
                retry={failure.kind === "retry" ? retry : undefined}
                back={
                  failure.kind === "missing"
                    ? { href: "/wallet", label: "Back to wallet" }
                    : undefined
                }
              />
            </Card>
          ) : !report ? (
            <>
              <Grid min="200px">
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
                <SkeletonRows count={4} />
              </Card>
            </>
          ) : (
            <>
              {failure && (
                <InlineError message={failure.message} onDismiss={retry} />
              )}
              <Grid min="200px">
                <Card>
                  <Stat
                    label="Income"
                    value={
                      <Amount
                        minor={report.income}
                        currency={currency}
                        tone="in"
                        sign="always"
                        hidden={refs.settings.hide_income}
                      />
                    }
                  />
                </Card>
                <Card>
                  <Stat
                    label="Spent"
                    value={
                      <Amount
                        minor={-report.expense}
                        currency={currency}
                        tone="out"
                        sign="auto"
                        hidden={hidden}
                      />
                    }
                  />
                </Card>
                <Card>
                  <Stat
                    label="Net"
                    value={
                      <Amount
                        minor={report.net}
                        currency={currency}
                        tone={report.net < 0 ? "out" : "in"}
                        sign="auto"
                        hidden={hidden}
                      />
                    }
                  />
                </Card>
                {!report.treat_transfers_as_flow &&
                  (report.transfers_in > 0 || report.transfers_out > 0) && (
                    <Card>
                      <Stat
                        label="Transfers"
                        value={
                          <span className={s.transfers}>
                            <span>
                              <Amount
                                minor={report.transfers_in}
                                currency={currency}
                                hidden={hidden}
                              />{" "}
                              in
                            </span>
                            <span>
                              <Amount
                                minor={report.transfers_out}
                                currency={currency}
                                hidden={hidden}
                              />{" "}
                              out
                            </span>
                          </span>
                        }
                      />
                    </Card>
                  )}
              </Grid>
              {missing.length > 0 && (
                <p className={s.note}>
                  <span>
                    Some amounts are left out: no rate for{" "}
                    {missingRatesText(missing)}.{" "}
                    <HoverLink href="/settings#rates">
                      Add a rate in Settings → Exchange rates
                    </HoverLink>
                  </span>
                </p>
              )}
              <div className={s.charts}>
                <CategoryDonut
                  slices={slices}
                  total={total}
                  currency={currency}
                  breakdown={filters.breakdown}
                  onBreakdown={(b) => setFilters({ ...filters, breakdown: b })}
                  onDrill={drill}
                  hidden={hidden}
                />
                {trendError ? (
                  <Card>
                    <ErrorState message={trendError} retry={retry} />
                  </Card>
                ) : trend ? (
                  <TrendChart
                    buckets={trend.buckets}
                    bucket={trend.bucket}
                    onBucket={(b) => setFilters({ ...filters, bucket: b })}
                    currency={currency}
                  />
                ) : (
                  <Card>
                    <Stack gap={3}>
                      <Skeleton width="50%" height={24} />
                      <Skeleton height={240} />
                    </Stack>
                  </Card>
                )}
              </div>
              <ByAccountTable
                rows={report.by_account}
                baseCurrency={currency}
                hidden={hidden}
                className={s.byAccount}
              />
              <Section
                title="Matching entries"
                meta={
                  <span role="status">
                    {plural(report.count, "entry", "entries")} in the totals
                    {!cursor && entries.length > report.count
                      ? ` · ${entries.length} listed, including transfers, loans and adjustments`
                      : ""}
                  </span>
                }
              >
                <Stack gap={3}>
                  {entriesError && (
                    <InlineError message={entriesError} onDismiss={retry} />
                  )}
                  <Card flush>
                    {entries.length ? (
                      <>
                        <LedgerTable
                          entries={entries}
                          accounts={accountsById}
                          categories={categoriesById}
                          onOpen={(entry) => setEditing(entry.id)}
                          caption="Entries matching the report filters"
                        />
                        {cursor && (
                          <div className={s.entriesFoot}>
                            <Button
                              full
                              loading={loadingMore}
                              onClick={() => void loadMore()}
                            >
                              Load more
                            </Button>
                          </div>
                        )}
                      </>
                    ) : (
                      !entriesError && (
                        <EmptyState
                          title="No matching entries"
                          text="No entries match these filters in this range."
                        />
                      )
                    )}
                  </Card>
                </Stack>
              </Section>
            </>
          )}
          {sheet && (
            <FilterSheet
              filters={filters}
              accounts={accounts}
              categories={refs.categories}
              tags={refs.tags}
              onApply={(next) => {
                setSheet(false);
                setFilters(next);
              }}
              onClose={() => setSheet(false)}
            />
          )}
          {editing && (
            <TransactionEditor
              key={editing}
              transactionId={editing}
              accounts={refs.accounts}
              categories={refs.categories}
              tags={refs.tags}
              baseCurrency={user?.default_currency || currency}
              onClose={() => setEditing(undefined)}
              onSaved={() => {
                setEditing(undefined);
                retry();
              }}
            />
          )}
        </Stack>
      )}
    </>
  );
}

export default function ReportsPage() {
  return (
    <Suspense fallback={null}>
      <ReportsView />
    </Suspense>
  );
}
