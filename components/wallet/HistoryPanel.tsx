"use client";
import { useEffect, useMemo, useState } from "react";
import { FilterOutlined } from "@ant-design/icons";
import {
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  InlineError,
  Input,
  Section,
  Select,
  SkeletonRows,
} from "../ui";
import { apiFetch } from "../../lib/api";
import {
  Account,
  buildLedgerQuery,
  LedgerEntry,
  LedgerFilters,
  LedgerType,
  Page,
  Period,
  Tag,
  WalletCategory,
} from "../../lib/wallet";
import { readShowAdjustments, writeShowAdjustments } from "../../lib/prefs";
import { accountMap, categoryMap, errorText } from "./data";
import { LedgerTable } from "./LedgerTable";
import s from "./wallet.module.css";

const TYPE_OPTIONS: { value: "" | LedgerType; label: string }[] = [
  { value: "", label: "All types" },
  { value: "EXPENSE", label: "Expenses" },
  { value: "INCOME", label: "Income" },
  { value: "TRANSFER", label: "Transfers" },
  { value: "SETTLEMENT", label: "Payments" },
];

/** Searchable, filterable history from GET /ledger with cursor paging. */
export function HistoryPanel({
  accounts,
  categories,
  tags,
  period,
  accountId,
  reloadKey,
  onOpen,
  title = "History",
}: {
  accounts: Account[];
  categories: WalletCategory[];
  tags: Tag[];
  period: Period;
  /** Fixes the account filter (account detail page). */
  accountId?: string;
  reloadKey: number;
  onOpen: (entry: LedgerEntry) => void;
  title?: string;
}) {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [type, setType] = useState<"" | LedgerType>("");
  const [account, setAccount] = useState("");
  const [category, setCategory] = useState("");
  const [tag, setTag] = useState("");
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [cursor, setCursor] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  // Opening balances and corrections clutter the combined history; they stay
  // visible on each account's own page.
  const [showAdjustments, setShowAdjustments] = useState(false);
  useEffect(() => setShowAdjustments(readShowAdjustments()), []);
  const toggleAdjustments = () => {
    const next = !showAdjustments;
    setShowAdjustments(next);
    writeShowAdjustments(next);
  };

  // Debounce the search box so each keystroke doesn't hit the API.
  useEffect(() => {
    const id = setTimeout(() => setQuery(q), 300);
    return () => clearTimeout(id);
  }, [q]);

  const filters: LedgerFilters = useMemo(
    () => ({
      period,
      q: query,
      types: type ? [type] : [],
      accounts: accountId ? [accountId] : account ? [account] : [],
      categories: category ? [category] : [],
      tags: tag ? [tag] : [],
      hideAdjustments: !accountId && !showAdjustments,
      limit: 30,
    }),
    [period, query, type, account, accountId, category, tag, showAdjustments],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    apiFetch<Page<LedgerEntry>>(`/api/v1/ledger${buildLedgerQuery(filters)}`)
      .then((page) => {
        if (cancelled) return;
        setEntries(page.data);
        setCursor(page.next_cursor);
      })
      .catch((cause) => {
        if (!cancelled) setError(errorText(cause, "Could not load history."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filters, reloadKey]);

  const loadMore = async () => {
    if (!cursor) return;
    setMore(true);
    try {
      const page = await apiFetch<Page<LedgerEntry>>(
        `/api/v1/ledger${buildLedgerQuery({ ...filters, cursor })}`,
      );
      setEntries((list) => [...list, ...page.data]);
      setCursor(page.next_cursor);
    } catch (cause) {
      setError(errorText(cause, "Could not load more."));
    } finally {
      setMore(false);
    }
  };

  const active =
    Number(Boolean(type)) +
    Number(Boolean(account)) +
    Number(Boolean(category)) +
    Number(Boolean(tag));
  const accountsById = useMemo(() => accountMap(accounts), [accounts]);
  const categoriesById = useMemo(() => categoryMap(categories), [categories]);

  return (
    <Section
      title={title}
      meta={
        entries.length
          ? `${entries.length}${cursor ? "+" : ""} in this period`
          : undefined
      }
      action={
        <div className={s.tools}>
          {!accountId && (
            <Chip selected={showAdjustments} onClick={toggleAdjustments}>
              Show adjustments
            </Chip>
          )}
          <Button
            size="sm"
            icon={<FilterOutlined />}
            aria-expanded={showFilters}
            aria-controls="history-filters"
            onClick={() => setShowFilters((v) => !v)}
          >
            Filters{active ? ` (${active})` : ""}
          </Button>
        </div>
      }
    >
      <div className={s.toolbar}>
        <div className={s.search}>
          <Input
            type="search"
            placeholder="Search transactions"
            aria-label="Search transactions"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>
      {showFilters && (
        <div className={s.filters} id="history-filters">
          <Field label="Type">
            {(a) => (
              <Select
                {...a}
                value={type}
                onChange={(e) => setType(e.target.value as "" | LedgerType)}
              >
                {TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {!accountId && (
            <Field label="Account">
              {(a) => (
                <Select
                  {...a}
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                >
                  <option value="">All accounts</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          <Field label="Category">
            {(a) => (
              <Select
                {...a}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Tag">
            {(a) => (
              <Select
                {...a}
                value={tag}
                onChange={(e) => setTag(e.target.value)}
              >
                <option value="">All tags</option>
                {tags.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {active > 0 && (
            <Button
              variant="ghost"
              onClick={() => {
                setType("");
                setAccount("");
                setCategory("");
                setTag("");
              }}
            >
              Clear filters
            </Button>
          )}
        </div>
      )}
      {error && (
        <InlineError
          message={error}
          onDismiss={() => setError("")}
          className={s.search}
        />
      )}
      <div aria-busy={loading} aria-live="polite">
        <Card flush>
          {loading && !entries.length ? (
            <SkeletonRows count={5} />
          ) : entries.length ? (
            <LedgerTable
              entries={entries}
              accounts={accountsById}
              categories={categoriesById}
              accountId={accountId}
              onOpen={onOpen}
              caption={title}
            />
          ) : (
            <EmptyState
              title="No transactions"
              text={
                query || active
                  ? "Nothing matches these filters in this period."
                  : "Nothing recorded in this period yet."
              }
            />
          )}
          {cursor && (
            <div className={s.loadMore}>
              <Button full loading={more} onClick={() => void loadMore()}>
                {more ? "Loading…" : "Load more"}
              </Button>
            </div>
          )}
        </Card>
      </div>
    </Section>
  );
}
