"use client";
import {
  BankOutlined,
  CalendarOutlined,
  DollarOutlined,
  FolderOutlined,
  NumberOutlined,
  SearchOutlined,
  SwapOutlined,
  TeamOutlined,
  UserOutlined,
  WalletOutlined,
} from "@ant-design/icons";
import { useSearchParams } from "next/navigation";
import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { useSession } from "../../components/SessionProvider";
import { PageTitle } from "../../components/shell/AppShell";
import {
  Amount,
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  InlineError,
  Input,
  List,
  ListRow,
  PageHeader,
  Section,
  Stack,
  useToast,
} from "../../components/ui";
import { PlanFormModal } from "../../components/wallet/PlanForm";
import { TransactionEditor } from "../../components/wallet/TransactionEditor";
import { useWalletRefs } from "../../components/wallet/data";
import { apiFetch } from "../../lib/api";
import { formatDate } from "../../lib/dates";
import { plural } from "../../lib/format";
import {
  cadenceText,
  hasAnyResults,
  normalizeSearch,
  searchCount,
  type SearchResults,
} from "../../lib/search";
import { formatMoney } from "../../lib/wallet";
import s from "./page.module.css";

const MIN_LENGTH = "Enter at least two characters.";

export default function Search() {
  const searchParams = useSearchParams();
  const { user } = useSession();
  const { refs } = useWalletRefs();
  const toast = useToast();
  const initial = searchParams.get("q") ?? "";
  const [query, setQuery] = useState(initial);
  const [searched, setSearched] = useState("");
  const [results, setResults] = useState<SearchResults>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editingTxn, setEditingTxn] = useState<string>();
  const [editingPlan, setEditingPlan] = useState<string>();
  const run = async (raw: string) => {
    const term = raw.trim();
    if (term.length < 2) {
      setError(MIN_LENGTH);
      return;
    }
    setError("");
    setBusy(true);
    try {
      const data = await apiFetch<Partial<SearchResults>>(
        `/api/v1/search?q=${encodeURIComponent(term)}`,
      );
      setResults(normalizeSearch(data));
      setSearched(term);
    } catch (x) {
      setError(x instanceof Error ? x.message : "Search failed.");
    } finally {
      setBusy(false);
    }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(query);
  };
  // /search?q=cabin (links, bookmarks, the browser's back button) runs the search.
  const ran = useRef("");
  useEffect(() => {
    if (initial.trim().length >= 2 && ran.current !== initial) {
      ran.current = initial;
      setQuery(initial);
      void run(initial);
    }
  }, [initial]);

  const count = results ? searchCount(results) : 0;
  const baseCurrency = user?.default_currency || "NPR";
  const refresh = (message: string) => {
    setEditingTxn(undefined);
    setEditingPlan(undefined);
    toast({ message });
    void run(searched);
  };
  const glyph = (icon: ReactNode) => (
    <span className={s.cover} aria-hidden>
      {icon}
    </span>
  );
  const matches = (n: number) => plural(n, "match", "matches");

  return (
    <>
      <PageTitle title="Search" />
      <PageHeader
        title="Search"
        description="Search your wallet, groups, and people from one place."
      />
      <Stack gap={5}>
        <Card>
          <form className={s.form} onSubmit={submit} role="search">
            <Field
              label="Search wallet, groups, and people"
              error={error === MIN_LENGTH ? error : undefined}
            >
              {(a) => (
                <Input
                  {...a}
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  required
                  minLength={2}
                  placeholder="Try a person, trip, account, or expense"
                  autoFocus
                  data-testid="search-input"
                />
              )}
            </Field>
            <Button
              type="submit"
              variant="primary"
              icon={<SearchOutlined />}
              loading={busy}
              className={s.submit}
            >
              Search
            </Button>
          </form>
          {error && error !== MIN_LENGTH && (
            <InlineError message={error} onDismiss={() => setError("")} />
          )}
          {results && (
            <p className={s.count} role="status">
              {plural(count, "result")} for “{searched}”
            </p>
          )}
        </Card>

        {results && !hasAnyResults(results) && (
          <Card>
            <EmptyState
              icon={<SearchOutlined />}
              title="No matches"
              text="Try a broader name, title, or tag."
            />
          </Card>
        )}

        {results && results.groups.length > 0 && (
          <Section title="Groups" meta={matches(results.groups.length)}>
            <Card flush>
              <List aria-label="Groups">
                {results.groups.map((item) => (
                  <li key={item.id}>
                    <ListRow
                      href={`/groups/${item.id}`}
                      leading={glyph(<TeamOutlined />)}
                      title={item.name}
                    />
                  </li>
                ))}
              </List>
            </Card>
          </Section>
        )}

        {results && results.expenses.length > 0 && (
          <Section
            title="Group expenses"
            meta={matches(results.expenses.length)}
          >
            <Card flush>
              <List aria-label="Group expenses">
                {results.expenses.map((item) => (
                  <li key={item.id}>
                    <ListRow
                      href={`/expenses/${item.id}`}
                      leading={glyph(<DollarOutlined />)}
                      title={item.description}
                      trailing={
                        <Amount minor={item.amount} currency={item.currency} />
                      }
                    />
                  </li>
                ))}
              </List>
            </Card>
          </Section>
        )}

        {results && results.users.length > 0 && (
          <Section title="People" meta={matches(results.users.length)}>
            <Card flush>
              <List aria-label="People">
                {results.users.map((item) => (
                  <li key={item.id}>
                    <ListRow
                      href={`/friends/${item.id}`}
                      leading={<Avatar name={item.name} />}
                      title={item.name}
                    />
                  </li>
                ))}
              </List>
            </Card>
          </Section>
        )}

        {results && results.transactions.length > 0 && (
          <Section
            title="Transactions"
            meta={matches(results.transactions.length)}
          >
            <Card flush>
              <List aria-label="Transactions">
                {results.transactions.map((t) => {
                  const name = t.title || t.description || "Transaction";
                  const when = t.planned ? t.due_at : t.occurred_at;
                  const meta = [
                    when ? `${t.planned ? "due " : ""}${formatDate(when)}` : "",
                    t.account_name || "",
                    t.tags.length
                      ? t.tags.map((x) => `#${x.name}`).join(" ")
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <li key={t.id}>
                      <ListRow
                        onClick={() => setEditingTxn(t.id)}
                        leading={glyph(<SwapOutlined />)}
                        title={name}
                        meta={meta || undefined}
                        trailing={
                          <>
                            <Amount minor={t.amount} currency={t.currency} />
                            {t.planned && <Badge tone="warning">Planned</Badge>}
                          </>
                        }
                        chevron
                      />
                    </li>
                  );
                })}
              </List>
            </Card>
          </Section>
        )}

        {results && results.accounts.length > 0 && (
          <Section title="Accounts" meta={matches(results.accounts.length)}>
            <Card flush>
              <List aria-label="Accounts">
                {results.accounts.map((a) => (
                  <li key={a.id}>
                    <ListRow
                      href={`/wallet/accounts/${a.id}`}
                      leading={glyph(<WalletOutlined />)}
                      title={a.name}
                      meta={a.currency}
                    />
                  </li>
                ))}
              </List>
            </Card>
          </Section>
        )}

        {results && results.loans.length > 0 && (
          <Section title="Loans" meta={matches(results.loans.length)}>
            <Card flush>
              <List aria-label="Loans">
                {results.loans.map((l) => (
                  <li key={l.id}>
                    <ListRow
                      href={`/wallet/loans/${l.id}`}
                      leading={glyph(<BankOutlined />)}
                      title={l.name}
                      meta={`${l.type === "LEND" ? "Lent" : "Borrowed"} · ${
                        l.paid_off
                          ? "paid off"
                          : `${formatMoney(l.remaining, l.currency)} left`
                      }`}
                      trailing={
                        l.paid_off ? (
                          <Badge tone="positive">Paid off</Badge>
                        ) : (
                          <Amount minor={l.remaining} currency={l.currency} />
                        )
                      }
                    />
                  </li>
                ))}
              </List>
            </Card>
          </Section>
        )}

        {results && results.planned.length > 0 && (
          <Section
            title="Planned payments"
            meta={matches(results.planned.length)}
          >
            <Card flush>
              <List aria-label="Planned payments">
                {results.planned.map((p) => (
                  <li key={p.id}>
                    <ListRow
                      onClick={() => setEditingPlan(p.id)}
                      leading={glyph(<CalendarOutlined />)}
                      title={p.title || "Planned payment"}
                      meta={`${cadenceText(p)}${
                        p.next_due_at
                          ? ` · next ${formatDate(p.next_due_at)}`
                          : ""
                      }`}
                      trailing={
                        <>
                          <Amount minor={p.amount} currency={p.currency} />
                          {!p.active && <Badge>Paused</Badge>}
                        </>
                      }
                      chevron
                    />
                  </li>
                ))}
              </List>
            </Card>
          </Section>
        )}

        {results && results.budgets.length > 0 && (
          <Section title="Budgets" meta={matches(results.budgets.length)}>
            <Card flush>
              <List aria-label="Budgets">
                {results.budgets.map((b) => (
                  <li key={b.id}>
                    <ListRow
                      href="/wallet/budgets"
                      leading={glyph(<DollarOutlined />)}
                      title={b.name}
                      trailing={
                        <Amount minor={b.amount} currency={b.currency} />
                      }
                    />
                  </li>
                ))}
              </List>
            </Card>
          </Section>
        )}

        {results && results.categories.length > 0 && (
          <Section title="Categories" meta={matches(results.categories.length)}>
            <Card flush>
              <List aria-label="Categories">
                {results.categories.map((c) => (
                  <li key={c.id}>
                    <ListRow
                      href={`/wallet/categories/${c.id}`}
                      leading={glyph(<FolderOutlined />)}
                      title={c.name}
                    />
                  </li>
                ))}
              </List>
            </Card>
          </Section>
        )}

        {results && results.tags.length > 0 && (
          <Section title="Tags" meta={matches(results.tags.length)}>
            <Card flush>
              <List aria-label="Tags">
                {results.tags.map((t) => (
                  <li key={t.id}>
                    <ListRow
                      href="/wallet/tags"
                      leading={glyph(<NumberOutlined />)}
                      title={`#${t.name}`}
                    />
                  </li>
                ))}
              </List>
            </Card>
          </Section>
        )}
      </Stack>

      {editingTxn && refs && (
        <TransactionEditor
          transactionId={editingTxn}
          accounts={refs.accounts}
          categories={refs.categories}
          tags={refs.tags}
          baseCurrency={baseCurrency}
          onClose={() => setEditingTxn(undefined)}
          onSaved={refresh}
        />
      )}
      {editingPlan && refs && (
        <PlanFormModal
          planId={editingPlan}
          accounts={refs.accounts}
          categories={refs.categories}
          tags={refs.tags}
          baseCurrency={baseCurrency}
          onClose={() => setEditingPlan(undefined)}
          onSaved={refresh}
        />
      )}
    </>
  );
}
