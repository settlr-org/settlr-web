"use client";
import { FormEvent, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  EllipsisOutlined,
  PlusOutlined,
  WalletOutlined,
} from "@ant-design/icons";
import { PageTitle } from "../../components/shell/AppShell";
import { useSession } from "../../components/SessionProvider";
import {
  Amount,
  AmountInput,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  FieldRow,
  FormActions,
  Grid,
  IconButton,
  InlineError,
  Input,
  List,
  ListRow,
  Menu,
  PageHeader,
  Progress,
  Section,
  Select,
  Sheet,
  Skeleton,
  SkeletonRows,
  Stack,
  Stat,
  Textarea,
  useConfirm,
  useLink,
  useToast,
} from "../../components/ui";
import { usePageData } from "../../components/usePageData";
import { apiDownload, apiFetch } from "../../lib/api";
import { Category, PersonalExpense, todayISO } from "../../lib/types";
import theme from "../../theme/theme.json";
import { plural } from "../../lib/format";
import { formatDate } from "../../lib/dates";
import s from "./page.module.css";

type Stats = {
  total: number;
  by_category:
    Record<string, number> | { category_id: string; total: number }[];
  by_month: { month: string; total: number }[];
};
type Budget = { month: string; amount: number; currency: string };

export default function Personal() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const confirm = useConfirm();
  const Link = useLink();
  const { user } = useSession();
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState<PersonalExpense>();
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const month = new Date().toISOString().slice(0, 7);

  const { data, loading, failure, reload } = usePageData(
    async () => {
      const [e, c, st, b] = await Promise.all([
        apiFetch<{ data: PersonalExpense[] }>("/api/v1/personal/expenses"),
        apiFetch<{ data: Category[] }>("/api/v1/categories"),
        apiFetch<Stats>("/api/v1/personal/stats"),
        apiFetch<Budget>(`/api/v1/personal/budget?month=${month}`),
      ]);
      return { expenses: e.data, categories: c.data, stats: st, budget: b };
    },
    [month],
    "Unable to load personal spending.",
  );
  const expenses = data?.expenses ?? [];
  const categories = data?.categories ?? [];
  const stats = data?.stats;
  const budget = data?.budget;
  // Budget follows the saved budget, else the user's default currency (was hard-coded NPR).
  const budgetCurrency =
    (budget?.amount ? budget.currency : undefined) ||
    user?.default_currency ||
    "NPR";

  const openNewExpense = () => {
    setEditing(undefined);
    setFormError("");
    setShow(true);
  };
  useEffect(() => {
    if (searchParams.get("new") !== "1") return;
    setEditing(undefined);
    setShow(true);
    router.replace("/personal");
  }, [router, searchParams]);

  const create = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setBusy(true);
    setFormError("");
    try {
      await apiFetch(
        editing
          ? `/api/v1/personal/expenses/${editing.id}`
          : "/api/v1/personal/expenses",
        {
          method: editing ? "PATCH" : "POST",
          body: JSON.stringify({
            description: d.get("description"),
            amount: Math.round(Number(d.get("amount")) * 100),
            currency: d.get("currency"),
            category_id: d.get("category_id") || undefined,
            expense_date: d.get("expense_date"),
            notes: d.get("notes"),
          }),
        },
      );
      setShow(false);
      toast({
        message: editing
          ? "Personal expense saved."
          : "Personal expense added.",
      });
      setEditing(undefined);
      await reload();
    } catch (x) {
      setFormError(
        x instanceof Error ? x.message : "Could not save personal expense.",
      );
    } finally {
      setBusy(false);
    }
  };
  const createCategory = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const d = new FormData(form);
    try {
      await apiFetch("/api/v1/categories", {
        method: "POST",
        body: JSON.stringify({
          name: d.get("name"),
          icon: "tag",
          color: theme.modes.light.primary,
        }),
      });
      form.reset();
      toast({ message: "Category created." });
      await reload();
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not create category.");
    }
  };
  const removeExpense = async (expense: PersonalExpense) => {
    const ok = await confirm({
      title: "Delete personal expense?",
      description: `“${expense.description}” will be permanently removed from your private ledger.`,
      confirmLabel: "Delete expense",
      danger: true,
    });
    if (!ok) return;
    try {
      await apiFetch(`/api/v1/personal/expenses/${expense.id}`, {
        method: "DELETE",
      });
      toast({ message: "Personal expense deleted." });
      await reload();
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not delete expense.");
    }
  };
  const saveBudget = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    try {
      await apiFetch(`/api/v1/personal/budget?month=${month}`, {
        method: "PUT",
        body: JSON.stringify({
          amount: Math.round(Number(d.get("budget")) * 100),
          currency: budgetCurrency,
        }),
      });
      toast({ message: "Budget updated." });
      await reload();
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not save budget.");
    }
  };
  // "Spent this month": stats.total is all-time, so take this month's bucket.
  const spent =
    (Array.isArray(stats?.by_month)
      ? stats.by_month.find((m) => m.month === month)?.total
      : undefined) ??
    expenses
      .filter((e) => e.expense_date?.startsWith(month))
      .reduce((n, e) => n + e.amount, 0);
  const percent = budget?.amount
    ? Math.min(100, Math.round((spent / budget.amount) * 100))
    : 0;
  const categoryName = (id?: string | null) =>
    categories.find((c) => c.id === id)?.name;

  return (
    <>
      <PageTitle title="Personal" />
      <PageHeader
        eyebrow="Just for you"
        title="Personal"
        description="Private spending, monthly budgets, and trends outside your groups."
        actions={
          <Button
            variant="primary"
            icon={<PlusOutlined />}
            onClick={openNewExpense}
          >
            Add personal expense
          </Button>
        }
      />

      {loading ? (
        <Stack gap={5}>
          <Grid min="200px" gap={3}>
            {[0, 1].map((i) => (
              <Card key={i}>
                <Stack gap={2}>
                  <Skeleton width="50%" height={14} />
                  <Skeleton width="70%" height={28} />
                </Stack>
              </Card>
            ))}
          </Grid>
          <Card flush>
            <SkeletonRows count={4} />
          </Card>
        </Stack>
      ) : failure && !data ? (
        <Card>
          <ErrorState
            message={failure.message}
            retry={failure.kind === "retry" ? reload : undefined}
            back={
              failure.kind === "missing"
                ? { href: "/wallet", label: "Back to wallet" }
                : undefined
            }
          />
        </Card>
      ) : (
        <Stack gap={5}>
          {error && (
            <InlineError message={error} onDismiss={() => setError("")} />
          )}
          <Card
            tone="muted"
            as="aside"
            aria-label="Where personal spending lives now"
          >
            <p className={s.note}>
              Personal expenses now live in your{" "}
              <Link href="/wallet">Wallet</Link> as expense transactions (on
              your default account), and budgets with categories and accounts
              are in <Link href="/wallet/budgets">Wallet → Budgets</Link>. This
              page keeps the legacy monthly budget, stats and CSV export until
              Wallet reports arrive.
            </p>
          </Card>
          <Grid min="200px" gap={3}>
            <Card as="section" aria-label="Spent this month">
              <Stat
                icon={<WalletOutlined />}
                label="Spent this month"
                value={
                  <Amount
                    minor={spent}
                    currency={budgetCurrency}
                    size="title"
                  />
                }
                hint={plural(expenses.length, "expense")}
              />
            </Card>
            <Card as="section" aria-label="Monthly budget">
              <Stat
                label="Monthly budget"
                value={
                  <Amount
                    minor={budget?.amount ?? 0}
                    currency={budgetCurrency}
                    size="title"
                  />
                }
                hint={
                  <Stack gap={1}>
                    <Progress value={percent} label="Budget used" />
                    <span>{percent}% used</span>
                  </Stack>
                }
              />
            </Card>
          </Grid>
          <div className={s.columns}>
            <div className={s.column}>
              <Section
                title="Recent personal expenses"
                meta={plural(expenses.length, "entry", "entries")}
                action={
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<DownloadOutlined />}
                    onClick={() =>
                      void apiDownload(
                        "/api/v1/personal/export.csv",
                        "settlr-personal-expenses.csv",
                      )
                    }
                  >
                    Export CSV
                  </Button>
                }
              >
                <Card flush>
                  {expenses.length ? (
                    <List aria-label="Recent personal expenses">
                      {expenses.map((e) => (
                        <li key={e.id}>
                          <ListRow
                            leading={
                              <span className={s.cover} aria-hidden>
                                <WalletOutlined />
                              </span>
                            }
                            title={
                              e.description ||
                              categoryName(e.category_id) ||
                              "Untitled expense"
                            }
                            meta={`${formatDate(e.expense_date)} · ${categoryName(e.category_id) || "Uncategorized"}`}
                            trailing={
                              <Stack direction="row" gap={2} align="center">
                                <Amount
                                  minor={-Math.abs(e.amount)}
                                  currency={e.currency}
                                  tone="out"
                                  sign="always"
                                />
                                <Menu
                                  label={`Actions for ${e.description}`}
                                  items={[
                                    {
                                      label: "Edit",
                                      icon: <EditOutlined />,
                                      onSelect: () => {
                                        setEditing(e);
                                        setFormError("");
                                        setShow(true);
                                      },
                                    },
                                    {
                                      label: "Delete",
                                      icon: <DeleteOutlined />,
                                      danger: true,
                                      onSelect: () => void removeExpense(e),
                                    },
                                  ]}
                                  trigger={({ open: _open, ...props }) => (
                                    <IconButton
                                      label={`Edit ${e.description}`}
                                      icon={<EllipsisOutlined />}
                                      size="sm"
                                      {...props}
                                    />
                                  )}
                                />
                              </Stack>
                            }
                          />
                        </li>
                      ))}
                    </List>
                  ) : (
                    <EmptyState
                      icon={<WalletOutlined />}
                      title="No personal expenses"
                      text="Track a private expense without adding it to a shared group."
                      action={
                        <Button
                          variant="primary"
                          icon={<PlusOutlined />}
                          onClick={openNewExpense}
                        >
                          Add personal expense
                        </Button>
                      }
                    />
                  )}
                </Card>
              </Section>
            </div>
            <div className={s.column}>
              <Section title="Budget" meta={month}>
                <Card>
                  <form onSubmit={saveBudget}>
                    <Stack gap={4}>
                      <Field label="Monthly limit">
                        {(a) => (
                          <AmountInput
                            {...a}
                            name="budget"
                            currency={budgetCurrency}
                            defaultValue={(budget?.amount ?? 0) / 100}
                          />
                        )}
                      </Field>
                      <FormActions
                        primary={
                          <Button variant="primary" type="submit">
                            Update budget
                          </Button>
                        }
                      />
                    </Stack>
                  </form>
                </Card>
              </Section>
              <Section
                title="Categories"
                meta="Create a private spending label"
              >
                <Card>
                  <form onSubmit={createCategory}>
                    <Stack gap={4}>
                      <Field label="Category name">
                        {(a) => (
                          <Input
                            {...a}
                            name="name"
                            required
                            placeholder="e.g. Subscriptions"
                          />
                        )}
                      </Field>
                      <FormActions
                        primary={
                          <Button type="submit" icon={<PlusOutlined />}>
                            Add category
                          </Button>
                        }
                      />
                    </Stack>
                  </form>
                </Card>
              </Section>
            </div>
          </div>
        </Stack>
      )}

      {show && (
        <Sheet
          title={editing ? "Edit personal expense" : "Add a personal expense"}
          description="Only you can see personal expenses."
          onClose={() => {
            setShow(false);
            setEditing(undefined);
          }}
        >
          <form onSubmit={create}>
            <Stack gap={4}>
              <Field label="Description">
                {(a) => (
                  <Input
                    {...a}
                    name="description"
                    defaultValue={editing?.description}
                    required
                    data-autofocus
                  />
                )}
              </Field>
              <FieldRow>
                <Field label="Amount">
                  {(a) => (
                    <Input
                      {...a}
                      name="amount"
                      type="number"
                      min=".01"
                      step=".01"
                      required
                      defaultValue={editing ? editing.amount / 100 : undefined}
                    />
                  )}
                </Field>
                <Field label="Currency">
                  {(a) => (
                    <Select
                      {...a}
                      name="currency"
                      defaultValue={
                        editing?.currency || user?.default_currency || "NPR"
                      }
                    >
                      <option>NPR</option>
                      <option>USD</option>
                      <option>EUR</option>
                      <option>INR</option>
                      <option>GBP</option>
                      <option>AUD</option>
                      <option>CAD</option>
                    </Select>
                  )}
                </Field>
              </FieldRow>
              <FieldRow>
                <Field label="Category">
                  {(a) => (
                    <Select
                      {...a}
                      name="category_id"
                      defaultValue={editing?.category_id || ""}
                    >
                      <option value="">Uncategorized</option>
                      {categories.map((c) => (
                        <option value={c.id} key={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Date">
                  {(a) => (
                    <Input
                      {...a}
                      name="expense_date"
                      type="date"
                      defaultValue={editing?.expense_date || todayISO()}
                    />
                  )}
                </Field>
              </FieldRow>
              <Field label="Notes" optional>
                {(a) => (
                  <Textarea {...a} name="notes" defaultValue={editing?.notes} />
                )}
              </Field>
              <FormActions
                error={formError}
                primary={
                  <Button variant="primary" type="submit" loading={busy}>
                    {editing ? "Save changes" : "Save personal expense"}
                  </Button>
                }
                secondary={
                  <Button
                    type="button"
                    onClick={() => {
                      setShow(false);
                      setEditing(undefined);
                    }}
                  >
                    Cancel
                  </Button>
                }
              />
            </Stack>
          </form>
        </Sheet>
      )}
    </>
  );
}
