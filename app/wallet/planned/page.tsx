"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CalendarOutlined,
  EditOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { PageTitle } from "../../../components/shell/AppShell";
import { useSession } from "../../../components/SessionProvider";
import {
  Amount,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  InlineError,
  List,
  ListRow,
  PageHeader,
  Section,
  SkeletonRows,
  Stack,
  useConfirm,
  useToast,
} from "../../../components/ui";
import { usePageData } from "../../../components/usePageData";
import { DeferredActions, flushOnLeave } from "../../../lib/undo";
import { apiFetch } from "../../../lib/api";
import { Page } from "../../../lib/wallet";
import {
  cadenceLabel,
  dueLabel,
  isOverdue,
  PayResult,
  PlannedItem,
  PlannedPayment,
  planStatus,
  splitPlans,
} from "../../../lib/planning";
import {
  accountMap,
  categoryMap,
  errorText,
  useWalletRefs,
  walletWrite,
} from "../../../components/wallet/data";
import { PlanTabs } from "../../../components/wallet/PlanTabs";
import { PlanFormModal } from "../../../components/wallet/PlanForm";
import {
  PayDialog,
  plannedDirection,
} from "../../../components/wallet/PlannedPanel";
import { TransactionEditor } from "../../../components/wallet/TransactionEditor";
import { ItemTile } from "../../../components/wallet/icons";
import { formatDate } from "../../../lib/dates";
import s from "./page.module.css";

type Row = {
  key: string;
  plan?: PlannedPayment;
  item: PlannedItem | null;
  name: string;
  status: string;
  late: boolean;
  type: PlannedItem["type"];
  amount: number;
  currency: string;
  accountId: string | null;
  toAccountId: string | null;
  categoryId: string | null;
  muted: boolean;
};

const shortDate = (iso: string) => formatDate(iso);

export default function PlannedPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const confirm = useConfirm();
  const { refs, error: refsError, reload } = useWalletRefs();
  const [error, setError] = useState("");
  const [editingPlan, setEditingPlan] = useState<string | "new" | null>(null);
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [paying, setPaying] = useState<PlannedItem>();
  const [busy, setBusy] = useState("");
  const { user } = useSession();
  const baseCurrency = user?.default_currency || "NPR";

  // Skipping has no server-side restore, so it is queued for a few seconds
  // with an Undo; leaving the page sends anything still queued.
  const deferred = useRef(new DeferredActions());
  const [held, setHeld] = useState<ReadonlySet<string>>(new Set());
  const overdueKeysRef = useRef<string[]>([]);
  const skippedRef = useRef(new Set<string>());

  const {
    data,
    loading,
    failure,
    reload: reloadPlans,
  } = usePageData(
    async () => {
      const [p, t] = await Promise.all([
        apiFetch<{ data: PlannedPayment[] }>("/api/v1/planned"),
        apiFetch<Page<PlannedItem>>(
          "/api/v1/transactions?planned=true&limit=200",
        ),
      ]);
      return {
        plans: p.data,
        // Standalone planned items: unpaid transactions that belong to no plan.
        singles: t.data.filter((i) => !i.planned_payment_id),
      };
    },
    [],
    "Could not load planned payments.",
  );
  useEffect(() => {
    if (!data) return;
    // Fresh data: rows skipped earlier are gone or advanced, so only rows
    // still waiting in the undo queue stay hidden.
    skippedRef.current.clear();
    setHeld((h) => new Set([...h].filter((k) => deferred.current.has(k))));
  }, [data]);
  const plans = data?.plans;
  const singles = useMemo(() => data?.singles ?? [], [data]);

  // /wallet/planned?new=1 opens the form (link from the wallet's empty state).
  useEffect(() => {
    if (searchParams.get("new") !== "1" || !refs) return;
    setEditingPlan("new");
    router.replace("/wallet/planned");
  }, [searchParams, refs, router]);

  const refresh = useCallback(
    (message?: string) => {
      if (message) toast({ message });
      setError("");
      void reloadPlans();
    },
    [reloadPlans, toast],
  );

  const release = (key: string) =>
    setHeld((h) => {
      const next = new Set(h);
      next.delete(key);
      return next;
    });
  useEffect(() => {
    const queue = deferred.current;
    const stop = flushOnLeave(queue);
    return () => {
      stop();
      void queue.flushAll();
    };
  }, []);

  const skip = (row: Row) => {
    if (!row.item) return;
    const item = row.item;
    setError("");
    setHeld((h) => new Set(h).add(row.key));
    const idempotencyKey = crypto.randomUUID();
    deferred.current.schedule(row.key, async ({ keepalive }) => {
      try {
        const result = await walletWrite<PayResult>(
          `/api/v1/transactions/${item.id}/skip`,
          "POST",
          undefined,
          { idempotencyKey, keepalive },
        );
        // Stay hidden until the reload below replaces the data.
        skippedRef.current.add(row.key);
        refresh(
          `Skipped “${row.name}”.${result.next?.due_at ? ` Next due ${shortDate(result.next.due_at)}.` : ""}`,
        );
      } catch (cause) {
        release(row.key);
        setError(errorText(cause, "Could not skip it."));
      }
    });
    toast({
      message: `Skipping “${row.name}” in 6s…`,
      action: {
        label: "Undo",
        onClick: () => {
          deferred.current.undo(row.key);
          release(row.key);
        },
      },
    });
  };

  const skipAllOverdue = async () => {
    // Send queued single skips first so the count is right and they cannot
    // fire (and 404) after the bulk skip.
    if (deferred.current.size) {
      await deferred.current.flushAll();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    const count = overdueKeysRef.current.filter(
      (k) => !skippedRef.current.has(k),
    ).length;
    if (!count) return;
    const ok = await confirm({
      title: `Skip ${count} overdue ${count === 1 ? "item" : "items"}?`,
      description:
        "Nothing is recorded. Every repeating plan moves to its next date from today; one-off items are removed.",
      confirmLabel: "Skip all overdue",
      danger: true,
    });
    if (!ok) return;
    setBusy("all");
    setError("");
    try {
      const { skipped } = await walletWrite<{ skipped: number }>(
        "/api/v1/transactions/skip-overdue",
        "POST",
      );
      refresh(
        `Skipped ${skipped} overdue ${skipped === 1 ? "payment" : "payments"}.`,
      );
    } catch (cause) {
      setError(errorText(cause, "Could not skip the overdue payments."));
    } finally {
      setBusy("");
    }
  };

  const now = new Date();
  const { recurring, oneTime } = useMemo(
    () => splitPlans(plans ?? []),
    [plans],
  );
  const toRow = (p: PlannedPayment): Row => ({
    key: p.id,
    plan: p,
    item: p.next ? { ...p.next, plan: { ...p, id: p.id } } : null,
    name: p.title || "Planned payment",
    status: planStatus(p, now),
    late: p.active && isOverdue(p.next_due_at, now),
    type: p.type,
    amount: p.amount,
    currency: p.currency,
    accountId: p.account_id,
    toAccountId: p.to_account_id,
    categoryId: p.category_id,
    muted: !p.active,
  });
  const singleRows: Row[] = singles.map((i) => ({
    key: i.id,
    item: i,
    name: i.title || "Planned payment",
    status: dueLabel(i.due_at, now),
    late: isOverdue(i.due_at, now),
    type: i.type,
    amount: i.amount,
    currency: i.currency,
    accountId: i.account_id,
    toAccountId: i.to_account_id,
    categoryId: i.category_id,
    muted: false,
  }));
  const oneTimeRows = [...oneTime.map(toRow), ...singleRows].sort(
    (a, b) =>
      Number(a.muted) - Number(b.muted) ||
      new Date(a.item?.due_at ?? 0).getTime() -
        new Date(b.item?.due_at ?? 0).getTime(),
  );

  const overdueRows = [...recurring.map(toRow), ...oneTimeRows].filter(
    (r) => r.late && r.item && !r.muted && !held.has(r.key),
  );
  const overdueCount = overdueRows.length;
  overdueKeysRef.current = overdueRows.map((r) => r.key);
  const accountsById = useMemo(() => accountMap(refs?.accounts ?? []), [refs]);
  const categoriesById = useMemo(
    () => categoryMap(refs?.categories ?? []),
    [refs],
  );

  const list = (rows: Row[], label: string) => (
    <List aria-label={label}>
      {rows
        .filter((row) => !held.has(row.key))
        .map((row) => {
          const category = row.categoryId
            ? categoriesById[row.categoryId]
            : undefined;
          const from = row.accountId
            ? accountsById[row.accountId]?.name
            : undefined;
          const to = row.toAccountId
            ? accountsById[row.toAccountId]?.name
            : undefined;
          const where =
            row.type === "TRANSFER"
              ? `${from ?? "—"} → ${to ?? "—"}`
              : (from ?? "No account yet");
          const direction = plannedDirection(row.type);
          const cadence = row.plan ? cadenceLabel(row.plan) : "One-time";
          const verb = row.type === "INCOME" ? "Receive" : "Pay";
          return (
            <li key={row.key}>
              <ListRow
                leading={
                  category ? (
                    <ItemTile icon={category.icon} color={category.color} />
                  ) : (
                    <Badge tone={row.late ? "negative" : "neutral"}>
                      <CalendarOutlined />
                    </Badge>
                  )
                }
                title={row.name}
                meta={[
                  row.plan && !row.plan.one_time ? cadence : "",
                  row.status,
                  where,
                  category?.name ?? "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
                trailing={
                  <>
                    <Amount
                      minor={direction.minor(row.amount)}
                      currency={row.currency}
                      tone={row.muted ? "neutral" : direction.tone}
                      sign={direction.sign}
                    />
                    <Stack direction="row" gap={1} align="center" wrap>
                      {row.late && <Badge tone="negative">Overdue</Badge>}
                      {row.muted && <Badge>{row.status}</Badge>}
                      {row.item && (
                        <>
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={Boolean(busy)}
                            aria-label={`${verb} ${row.name}`}
                            onClick={() => setPaying(row.item!)}
                          >
                            {verb}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={Boolean(busy)}
                            aria-label={`Skip ${row.name}`}
                            onClick={() => void skip(row)}
                          >
                            {busy === row.key ? "Skipping…" : "Skip"}
                          </Button>
                        </>
                      )}
                      <IconButton
                        size="sm"
                        label={`Edit ${row.name}`}
                        icon={<EditOutlined />}
                        onClick={() =>
                          row.plan
                            ? setEditingPlan(row.plan.id)
                            : setEditingItem(row.key)
                        }
                      />
                    </Stack>
                  </>
                }
              />
            </li>
          );
        })}
    </List>
  );

  return (
    <>
      <PageTitle title="Planned payments" />
      <PageHeader
        title="Planned payments"
        description="Rent, salary and subscriptions waiting to be paid — pay or skip each one."
        back={{ href: "/wallet", label: "Wallet" }}
        actions={
          <>
            {overdueCount > 0 && (
              <Button
                disabled={Boolean(busy)}
                onClick={() => void skipAllOverdue()}
                data-testid="planned-skip-overdue"
              >
                {busy === "all"
                  ? "Skipping…"
                  : `Skip all overdue (${overdueCount})`}
              </Button>
            )}
            <Button
              variant="primary"
              icon={<PlusOutlined />}
              disabled={!refs}
              onClick={() => setEditingPlan("new")}
              data-testid="planned-create"
            >
              Plan a payment
            </Button>
          </>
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
            <SkeletonRows count={4} />
          </Card>
        )
      ) : (
        <Stack gap={5}>
          {error && (
            <InlineError message={error} onDismiss={() => setError("")} />
          )}
          {loading ? (
            <Card flush>
              <SkeletonRows count={4} />
            </Card>
          ) : failure && !plans ? (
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
          ) : !plans?.length && !singles.length ? (
            <Card>
              <EmptyState
                icon={<CalendarOutlined />}
                title="Nothing planned yet"
                text="Plan rent, salary or a subscription once; Settlr reminds you on the wallet when it is due."
                action={
                  <Button
                    variant="primary"
                    icon={<PlusOutlined />}
                    onClick={() => setEditingPlan("new")}
                  >
                    Plan a payment
                  </Button>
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
              <div className={s.sections}>
                <Section
                  title="Recurring"
                  meta={
                    recurring.length
                      ? `${recurring.filter((p) => p.active).length} active`
                      : "Nothing repeating yet"
                  }
                >
                  <Card flush>
                    {recurring.length ? (
                      list(recurring.map(toRow), "Recurring")
                    ) : (
                      <EmptyState
                        title="Repeating payments show here"
                        text="Monthly rent, a yearly fee or a weekly transfer."
                      />
                    )}
                  </Card>
                </Section>
                <Section
                  title="One-time"
                  meta={
                    oneTimeRows.length
                      ? `${oneTimeRows.filter((r) => !r.muted).length} waiting`
                      : "Nothing one-off planned"
                  }
                >
                  <Card flush>
                    {oneTimeRows.length ? (
                      list(oneTimeRows, "One-time")
                    ) : (
                      <EmptyState
                        title="One-off payments show here"
                        text="A flight or a yearly fee you will pay once."
                      />
                    )}
                  </Card>
                </Section>
              </div>
            </>
          )}
          {editingPlan && (
            <PlanFormModal
              planId={editingPlan === "new" ? undefined : editingPlan}
              accounts={refs.accounts}
              categories={refs.categories}
              tags={refs.tags}
              baseCurrency={baseCurrency}
              onClose={() => setEditingPlan(null)}
              onSaved={(message) => {
                setEditingPlan(null);
                refresh(message);
              }}
            />
          )}
          {editingItem && (
            <TransactionEditor
              transactionId={editingItem}
              accounts={refs.accounts}
              categories={refs.categories}
              tags={refs.tags}
              baseCurrency={baseCurrency}
              onClose={() => setEditingItem(null)}
              onSaved={(message) => {
                setEditingItem(null);
                refresh(message);
              }}
            />
          )}
          {paying && (
            <PayDialog
              item={paying}
              accounts={refs.accounts}
              onClose={() => setPaying(undefined)}
              onPaid={(result) => {
                const name = paying.title || "planned payment";
                const verb = paying.type === "INCOME" ? "Received" : "Paid";
                setPaying(undefined);
                refresh(
                  `${verb} “${name}”.${result.next?.due_at ? ` Next due ${shortDate(result.next.due_at)}.` : ""}`,
                );
              }}
            />
          )}
        </Stack>
      )}
    </>
  );
}
