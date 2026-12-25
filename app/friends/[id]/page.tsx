"use client";
import {
  BankOutlined,
  DeleteOutlined,
  DollarOutlined,
  MoreOutlined,
  SafetyCertificateOutlined,
  SwapOutlined,
  TeamOutlined,
  UserAddOutlined,
} from "@ant-design/icons";
import { useParams, useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { useSession } from "../../../components/SessionProvider";
import { PageTitle } from "../../../components/shell/AppShell";
import {
  Amount,
  AmountInput,
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  FormActions,
  IconButton,
  InlineError,
  Input,
  List,
  ListRow,
  Menu,
  PageHeader,
  Section,
  Segmented,
  Sheet,
  Skeleton,
  SkeletonRows,
  Stack,
  buttonClass,
  useConfirm,
  useToast,
} from "../../../components/ui";
import { usePageData } from "../../../components/usePageData";
import { apiFetch } from "../../../lib/api";
import { formatDate } from "../../../lib/dates";
import { plural } from "../../../lib/format";
import { type Expense, type Settlement } from "../../../lib/types";
import s from "./page.module.css";

type Person = { id: string; name: string; avatar_url?: string };
type Payment = {
  bank_qr_url: string;
  bank_name: string;
  payment_handle: string;
};
type Ledger = { group_id: string; title: string };
type Balances = {
  data: { user_id: string; amount: number }[];
  currency: string;
};
type Entry =
  | { kind: "expense"; at: string; expense: Expense }
  | { kind: "settlement"; at: string; settlement: Settlement };

const settled = <T,>(r: PromiseSettledResult<T>) =>
  r.status === "fulfilled" ? r.value : undefined;

export default function FriendDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useSession();
  const toast = useToast();
  const confirm = useConfirm();
  const [error, setError] = useState("");
  const [requested, setRequested] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [settling, setSettling] = useState(false);
  const {
    data,
    loading,
    failure,
    reload: load,
  } = usePageData(
    async () => {
      const person = await apiFetch<Person>(`/api/v1/users/${id}`);
      const [l, pay] = await Promise.allSettled([
        apiFetch<Ledger>(`/api/v1/friends/${id}/ledger`),
        apiFetch<Payment>(`/api/v1/users/${id}/payment-info`),
      ]);
      const ledger = settled(l);
      const payment = settled(pay);
      if (!ledger) return { person, ledger, payment };
      const [b, e, st] = await Promise.allSettled([
        apiFetch<Balances>(`/api/v1/groups/${ledger.group_id}/balances`),
        apiFetch<{ data: Expense[] }>(
          `/api/v1/groups/${ledger.group_id}/expenses?limit=100`,
        ),
        apiFetch<{ data: Settlement[] }>(
          `/api/v1/groups/${ledger.group_id}/settlements?limit=100`,
        ),
      ]);
      return {
        person,
        ledger,
        payment,
        balances: settled(b),
        expenses: settled(e)?.data ?? [],
        settlements: settled(st)?.data ?? [],
      };
    },
    [id],
    "Could not load person.",
  );
  const person = data?.person;
  const ledger = data?.ledger;
  const payment = data?.payment;
  const currency = data?.balances?.currency ?? "NPR";
  const balance =
    data?.balances?.data.find((x) => x.user_id === user?.id)?.amount ?? 0;
  const entries: Entry[] = [
    ...(data?.expenses ?? []).map<Entry>((expense) => ({
      kind: "expense",
      at: expense.expense_date,
      expense,
    })),
    ...(data?.settlements ?? []).map<Entry>((settlement) => ({
      kind: "settlement",
      at: settlement.settled_at,
      settlement,
    })),
  ]
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .slice(0, 20);
  const who = (userId: string) =>
    userId === user?.id ? "You" : (person?.name ?? "They");

  const request = async () => {
    setRequesting(true);
    setError("");
    try {
      await apiFetch(`/api/v1/friends/${id}/request`, { method: "POST" });
      setRequested(true);
      toast({ message: "Friend request sent." });
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not send request.");
    } finally {
      setRequesting(false);
    }
  };
  const remove = async (block = false) => {
    if (!person) return;
    const ok = await confirm({
      title: `${block ? "Block" : "Remove"} ${person.name}?`,
      description: block
        ? "They will no longer be able to connect with you."
        : "Their friendship and direct ledger will be removed from your circle.",
      confirmLabel: block ? "Block user" : "Remove friend",
      danger: true,
    });
    if (!ok) return;
    setError("");
    try {
      await apiFetch(`/api/v1/friends/${id}${block ? "/block" : ""}`, {
        method: block ? "POST" : "DELETE",
      });
      toast({
        message: block ? `${person.name} blocked.` : `${person.name} removed.`,
      });
      router.replace("/friends");
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not update friendship.");
    }
  };

  const sentence = !ledger
    ? "Not connected yet"
    : balance > 0
      ? `${person?.name} owes you`
      : balance < 0
        ? `You owe ${person?.name}`
        : "You are settled up";

  if (loading)
    return (
      <>
        <PageTitle title="Person" />
        <PageHeader
          title="Person"
          back={{ href: "/friends", label: "All friends" }}
        />
        <Stack gap={5}>
          <Card hero>
            <div className={s.hero}>
              <Skeleton width={64} height={64} circle />
              <Stack gap={2} className={s.heroText}>
                <Skeleton width="40%" height={22} />
                <Skeleton width="25%" height={14} />
              </Stack>
            </div>
          </Card>
          <Card flush>
            <SkeletonRows count={3} />
          </Card>
        </Stack>
      </>
    );
  if (failure || !person)
    return (
      <>
        <PageTitle title="Person" />
        <PageHeader
          title="Person"
          back={{ href: "/friends", label: "All friends" }}
        />
        <Card>
          <ErrorState
            message={failure?.message ?? "Could not load person."}
            retry={failure?.kind === "missing" ? undefined : load}
            back={{ href: "/friends", label: "All friends" }}
          />
        </Card>
      </>
    );

  return (
    <>
      <PageTitle title={person.name} />
      <PageHeader
        title={person.name}
        eyebrow={ledger ? "Connected friend" : "Settlr member"}
        back={{ href: "/friends", label: "All friends" }}
        actions={
          ledger ? (
            <>
              <Button
                icon={<TeamOutlined />}
                href={`/groups/${ledger.group_id}`}
              >
                Open ledger
              </Button>
              <Button
                variant="primary"
                icon={<SwapOutlined />}
                onClick={() => setSettling(true)}
                data-testid="friend-settle"
              >
                Settle up
              </Button>
              <Menu
                label="More actions"
                align="right"
                items={[
                  {
                    label: "Remove friend",
                    icon: <DeleteOutlined />,
                    onSelect: () => void remove(false),
                    danger: true,
                  },
                  {
                    label: "Block user",
                    icon: <SafetyCertificateOutlined />,
                    onSelect: () => void remove(true),
                    danger: true,
                  },
                ]}
                trigger={({ open: _open, ...props }) => (
                  <IconButton
                    label="More actions"
                    icon={<MoreOutlined />}
                    {...props}
                  />
                )}
              />
            </>
          ) : (
            <Button
              variant="primary"
              icon={<UserAddOutlined />}
              disabled={requested}
              loading={requesting}
              onClick={() => void request()}
            >
              {requested ? "Request sent" : "Add friend"}
            </Button>
          )
        }
      />

      <Stack gap={5}>
        {error && (
          <InlineError message={error} onDismiss={() => setError("")} />
        )}

        <Card hero>
          <div className={s.hero}>
            <Avatar
              name={person.name}
              src={person.avatar_url}
              size={64}
              tone="warm"
            />
            <div className={s.heroText}>
              <p className={s.sentence}>{sentence}</p>
              {ledger ? (
                <Amount
                  minor={balance}
                  currency={currency}
                  tone="auto"
                  sign="always"
                  size="display"
                />
              ) : (
                <p className={s.heroMeta}>
                  Send a request to share a direct ledger.
                </p>
              )}
            </div>
            {ledger && (
              <Badge
                tone={
                  balance > 0
                    ? "positive"
                    : balance < 0
                      ? "negative"
                      : "neutral"
                }
              >
                {balance > 0
                  ? "You are owed"
                  : balance < 0
                    ? "You owe"
                    : "Settled"}
              </Badge>
            )}
          </div>
        </Card>

        {ledger && (
          <>
            <Section
              title="Direct ledger"
              meta={
                entries.length
                  ? `${plural(data?.expenses?.length ?? 0, "expense")} · ${plural(
                      data?.settlements?.length ?? 0,
                      "payment",
                    )}`
                  : "Nothing shared yet"
              }
              action={
                <Button size="sm" href={`/groups/${ledger.group_id}`}>
                  View all
                </Button>
              }
            >
              <Card flush>
                {entries.length ? (
                  <List aria-label="Direct ledger">
                    {entries.map((entry) =>
                      entry.kind === "expense" ? (
                        <li key={`e-${entry.expense.id}`}>
                          <ListRow
                            href={`/expenses/${entry.expense.id}`}
                            leading={
                              <span className={s.cover} aria-hidden>
                                <DollarOutlined />
                              </span>
                            }
                            title={entry.expense.description}
                            meta={`${who(entry.expense.paid_by)} paid · ${formatDate(
                              entry.expense.expense_date,
                            )}`}
                            trailing={
                              <Amount
                                minor={entry.expense.amount}
                                currency={entry.expense.currency}
                              />
                            }
                          />
                        </li>
                      ) : (
                        <li key={`s-${entry.settlement.id}`}>
                          <ListRow
                            leading={
                              <span
                                className={`${s.cover} ${s.coverSettle}`}
                                aria-hidden
                              >
                                <SwapOutlined />
                              </span>
                            }
                            title={entry.settlement.note || "Payment"}
                            meta={`${who(entry.settlement.from_user)} paid ${who(
                              entry.settlement.to_user,
                            ).toLowerCase()} · ${formatDate(entry.settlement.settled_at)}`}
                            trailing={
                              <>
                                <Amount
                                  minor={entry.settlement.amount}
                                  currency={entry.settlement.currency}
                                />
                                <Badge>Settlement</Badge>
                              </>
                            }
                          />
                        </li>
                      ),
                    )}
                  </List>
                ) : (
                  <EmptyState
                    icon={<DollarOutlined />}
                    title="No shared expenses yet"
                    text="Expenses and payments between the two of you will show here."
                    action={
                      <Button href={`/groups/${ledger.group_id}`}>
                        Open ledger
                      </Button>
                    }
                  />
                )}
              </Card>
            </Section>

            <Section
              title="Payment details"
              meta="Use the method your friend has shared"
            >
              <Card flush>
                {payment?.bank_name ||
                payment?.payment_handle ||
                payment?.bank_qr_url ? (
                  <List aria-label="Payment details">
                    <li>
                      <ListRow
                        leading={
                          <span className={s.cover} aria-hidden>
                            <BankOutlined />
                          </span>
                        }
                        title={payment.bank_name || "Not provided"}
                        meta="Bank"
                      />
                    </li>
                    <li>
                      <ListRow
                        leading={
                          <span className={s.cover} aria-hidden>
                            <SwapOutlined />
                          </span>
                        }
                        title={payment.payment_handle || "Not provided"}
                        meta="Payment handle"
                        trailing={
                          payment.bank_qr_url ? (
                            <a
                              className={buttonClass({ size: "sm" })}
                              href={payment.bank_qr_url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Open payment QR
                            </a>
                          ) : undefined
                        }
                      />
                    </li>
                  </List>
                ) : (
                  <EmptyState
                    icon={<BankOutlined />}
                    title="No payment details shared yet"
                    text={`${person.name} has not added a bank or payment handle.`}
                  />
                )}
              </Card>
            </Section>
          </>
        )}
      </Stack>

      {settling && ledger && user && (
        <SettleSheet
          groupId={ledger.group_id}
          currency={currency}
          userId={user.id}
          friend={person}
          balance={balance}
          onClose={() => setSettling(false)}
          onDone={() => {
            setSettling(false);
            toast({ message: "Payment recorded." });
            void load();
          }}
        />
      )}
    </>
  );
}

/** Records a payment between the two of you on the direct ledger. */
function SettleSheet({
  groupId,
  currency,
  userId,
  friend,
  balance,
  onClose,
  onDone,
}: {
  groupId: string;
  currency: string;
  userId: string;
  friend: Person;
  balance: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const [direction, setDirection] = useState<"paid" | "received">(
    balance > 0 ? "received" : "paid",
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const amount = Math.round(Number(d.get("amount")) * 100);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a positive amount.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await apiFetch(`/api/v1/groups/${groupId}/settlements`, {
        method: "POST",
        body: JSON.stringify({
          from_user: direction === "paid" ? userId : friend.id,
          to_user: direction === "paid" ? friend.id : userId,
          amount,
          currency,
          note: String(d.get("note") || "") || undefined,
          settled_at: new Date().toISOString(),
        }),
      });
      onDone();
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not record settlement.");
      setBusy(false);
    }
  };
  return (
    <Sheet
      title="Settle up"
      description="Record a payment that already happened. This updates both balances."
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <Stack gap={4}>
          <Segmented
            label="Who paid"
            value={direction}
            onChange={setDirection}
            options={[
              { id: "paid", label: `I paid ${friend.name}` },
              { id: "received", label: `${friend.name} paid me` },
            ]}
          />
          <Field label="Amount">
            {(a) => (
              <AmountInput
                {...a}
                name="amount"
                currency={currency}
                required
                defaultValue={
                  balance ? (Math.abs(balance) / 100).toFixed(2) : ""
                }
                data-autofocus
              />
            )}
          </Field>
          <Field label="Note" optional>
            {(a) => (
              <Input {...a} name="note" placeholder="Cash, bank transfer…" />
            )}
          </Field>
          <FormActions
            error={error}
            primary={
              <Button variant="primary" type="submit" loading={busy}>
                Record payment
              </Button>
            }
            secondary={
              <Button type="button" onClick={onClose}>
                Cancel
              </Button>
            }
          />
        </Stack>
      </form>
    </Sheet>
  );
}
