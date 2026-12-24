"use client";
import {
  BarChartOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EllipsisOutlined,
  MailOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  StopOutlined,
  TeamOutlined,
  UserAddOutlined,
  UserDeleteOutlined,
} from "@ant-design/icons";
import { useParams, useRouter } from "next/navigation";
import { type FormEvent, useMemo, useState } from "react";
import { useSession } from "../../../../components/SessionProvider";
import { PageTitle } from "../../../../components/shell/AppShell";
import {
  Amount,
  AmountInput,
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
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
  Section,
  Select,
  Sheet,
  Skeleton,
  SkeletonRows,
  Stack,
  Stat,
  Textarea,
  useConfirm,
  useToast,
} from "../../../../components/ui";
import { usePageData } from "../../../../components/usePageData";
import { apiDownload, apiFetch } from "../../../../lib/api";
import { formatDate, formatDateTime } from "../../../../lib/dates";
import { plural } from "../../../../lib/format";
import {
  type Event,
  type Friend,
  type Group,
  type Member,
  labelize,
  todayISO,
} from "../../../../lib/types";
import s from "./page.module.css";

type Recurring = {
  id: string;
  description: string;
  amount: number;
  currency: string;
  frequency: string;
  next_run_at: string;
  active: boolean;
};
type Stats = {
  total_spent: number;
  average_expense: number;
  expense_count: number;
  by_category: { category: string; total: number; count: number }[];
  by_member: {
    user_id: string;
    name: string;
    total_paid: number;
    count: number;
  }[];
};

const CURRENCIES = ["NPR", "USD", "EUR", "GBP", "INR", "AUD", "CAD", "JPY"];
const GROUP_TYPES = ["HOME", "TRIP", "COUPLE", "EVENT", "OTHER"];
const roleTone = (role: string) =>
  role === "OWNER" ? "brand" : role === "ADMIN" ? "positive" : "neutral";

export default function ManageGroup() {
  const confirm = useConfirm();
  const toast = useToast();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useSession();
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [recurringError, setRecurringError] = useState("");
  const [saving, setSaving] = useState(false);
  const [creatingRecurring, setCreatingRecurring] = useState(false);
  const [sheet, setSheet] = useState<"add" | "invite" | null>(null);
  const { data, loading, failure, reload } = usePageData(
    async () => {
      const [g, m, f, r, st, a] = await Promise.all([
        apiFetch<Group>(`/api/v1/groups/${id}`),
        apiFetch<{ data: Member[] }>(`/api/v1/groups/${id}/members`),
        apiFetch<{ data: Friend[] }>(`/api/v1/friends`),
        apiFetch<{ data: Recurring[] }>(`/api/v1/groups/${id}/recurring`),
        apiFetch<Stats>(`/api/v1/groups/${id}/stats?range=all`),
        apiFetch<{ data: Event[] }>(`/api/v1/groups/${id}/activity?limit=20`),
      ]);
      return {
        group: g,
        members: m.data,
        friends: f.data,
        recurring: r.data,
        stats: st,
        events: a.data,
      };
    },
    [id],
    "Could not load group controls.",
  );
  const group = data?.group;
  const members = useMemo(() => data?.members ?? [], [data]);
  const friends = data?.friends ?? [];
  const recurring = data?.recurring ?? [];
  const stats = data?.stats;
  const events = data?.events ?? [];
  const myRole = useMemo(
    () => members.find((member) => member.id === user?.id)?.role,
    [members, user],
  );
  const admin = myRole === "OWNER" || myRole === "ADMIN";
  const eligibleFriends = friends.filter(
    (friend) => !members.some((member) => member.id === friend.user_id),
  );

  const update = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSaving(true);
    setFormError("");
    try {
      await apiFetch(`/api/v1/groups/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: data.get("name"),
          description: data.get("description"),
          currency: data.get("currency"),
          group_type: data.get("group_type"),
          information: data.get("information"),
          simplify_debts: data.get("simplify_debts") === "on",
        }),
      });
      toast({ message: "Group settings saved." });
      await reload();
    } catch (x) {
      setFormError(x instanceof Error ? x.message : "Could not save group.");
    } finally {
      setSaving(false);
    }
  };
  const createRecurring = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setCreatingRecurring(true);
    setRecurringError("");
    try {
      await apiFetch(`/api/v1/groups/${id}/recurring`, {
        method: "POST",
        body: JSON.stringify({
          description: data.get("description"),
          amount: Math.round(Number(data.get("amount")) * 100),
          currency: group?.currency,
          paid_by: data.get("paid_by"),
          frequency: data.get("frequency"),
          start_date: data.get("start_date"),
          split_mode: "EQUAL",
          splits: members.map((member) => ({ user_id: member.id })),
        }),
      });
      form.reset();
      toast({ message: "Recurring expense created." });
      await reload();
    } catch (x) {
      setRecurringError(
        x instanceof Error ? x.message : "Could not create recurring expense.",
      );
    } finally {
      setCreatingRecurring(false);
    }
  };
  const action = async (
    path: string,
    method: "POST" | "PATCH" | "DELETE",
    body?: object,
    message?: string,
  ) => {
    setError("");
    try {
      await apiFetch(path, {
        method,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (message) toast({ message });
      await reload();
    } catch (x) {
      setError(x instanceof Error ? x.message : "Action failed.");
    }
  };
  const removeMember = async (member: Member) => {
    if (
      !(await confirm({
        title: `Remove ${member.name}?`,
        description: "They will no longer have access to this group.",
        confirmLabel: "Remove member",
        danger: true,
      }))
    )
      return;
    await action(
      `/api/v1/groups/${id}/members/${member.id}`,
      "DELETE",
      undefined,
      `${member.name} removed.`,
    );
  };
  const removeRecurring = async (item: Recurring) => {
    if (
      !(await confirm({
        title: `Delete ${item.description}?`,
        description: "This recurring expense will be permanently removed.",
        confirmLabel: "Delete recurring expense",
        danger: true,
      }))
    )
      return;
    await action(
      `/api/v1/recurring/${item.id}`,
      "DELETE",
      undefined,
      "Recurring expense deleted.",
    );
  };
  const leaveOrRemove = async (kind: "archive" | "delete" | "leave") => {
    if (
      !(await confirm({
        title: `${labelize(kind)} “${group?.name}”?`,
        description:
          kind === "delete"
            ? "This group, its expenses and its settlements will be permanently removed."
            : "You can change this later from the group settings.",
        confirmLabel: labelize(kind),
        danger: kind === "delete",
        requireText: kind === "delete" ? "DELETE" : undefined,
      }))
    )
      return;
    setError("");
    try {
      if (kind === "archive")
        await apiFetch(`/api/v1/groups/${id}/archive`, { method: "POST" });
      else if (kind === "delete")
        await apiFetch(`/api/v1/groups/${id}`, { method: "DELETE" });
      else await apiFetch(`/api/v1/groups/${id}/leave`, { method: "POST" });
      toast({
        message:
          kind === "archive"
            ? "Group archived."
            : kind === "delete"
              ? "Group deleted."
              : "You left the group.",
      });
      router.replace("/groups");
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not complete action.");
    }
  };

  return (
    <>
      <PageTitle title={group ? `Manage ${group.name}` : "Manage group"} />
      <PageHeader
        back={{
          href: `/groups/${id}`,
          label: group ? group.name : "Back to group",
        }}
        title="Manage group"
        description={
          group ? (
            <>
              {group.name} · {plural(members.length, "member")}
              {myRole && (
                <>
                  {" "}
                  · <Badge tone={roleTone(myRole)}>{labelize(myRole)}</Badge>
                </>
              )}
            </>
          ) : (
            "Membership, recurring costs, reports and ledger settings."
          )
        }
      />

      {loading ? (
        <Stack gap={5}>
          <Card>
            <Stack gap={4}>
              <Skeleton width="30%" height={22} />
              <Skeleton height={44} />
              <Skeleton height={44} />
              <Skeleton height={44} />
            </Stack>
          </Card>
          <Card flush>
            <SkeletonRows count={3} />
          </Card>
        </Stack>
      ) : failure ? (
        <Card>
          <ErrorState
            message={failure.message}
            retry={failure.kind === "retry" ? reload : undefined}
            back={
              failure.kind === "missing"
                ? { href: "/groups", label: "All groups" }
                : undefined
            }
          />
        </Card>
      ) : (
        group && (
          <Stack gap={6}>
            {error && (
              <InlineError message={error} onDismiss={() => setError("")} />
            )}

            <Section
              title="Group details"
              meta={
                admin
                  ? "The details everyone sees"
                  : "Only an owner or admin can change these"
              }
            >
              <Card>
                <form onSubmit={update}>
                  <Stack gap={4}>
                    <Field label="Name">
                      {(a) => (
                        <Input
                          {...a}
                          name="name"
                          defaultValue={group.name}
                          required
                          maxLength={100}
                          disabled={!admin}
                        />
                      )}
                    </Field>
                    <FieldRow>
                      <Field label="Currency">
                        {(a) => (
                          <Select
                            {...a}
                            name="currency"
                            defaultValue={group.currency}
                            disabled={!admin}
                          >
                            {CURRENCIES.map((x) => (
                              <option key={x}>{x}</option>
                            ))}
                          </Select>
                        )}
                      </Field>
                      <Field label="Group type">
                        {(a) => (
                          <Select
                            {...a}
                            name="group_type"
                            defaultValue={group.group_type}
                            disabled={!admin}
                          >
                            {GROUP_TYPES.map((x) => (
                              <option key={x} value={x}>
                                {labelize(x)}
                              </option>
                            ))}
                          </Select>
                        )}
                      </Field>
                    </FieldRow>
                    <Field label="Description" optional>
                      {(a) => (
                        <Input
                          {...a}
                          name="description"
                          defaultValue={group.description}
                          disabled={!admin}
                        />
                      )}
                    </Field>
                    <Field
                      label="Group information"
                      optional
                      hint="House rules, payment details, or useful context"
                    >
                      {(a) => (
                        <Textarea
                          {...a}
                          name="information"
                          defaultValue={group.information}
                          disabled={!admin}
                        />
                      )}
                    </Field>
                    <Checkbox
                      name="simplify_debts"
                      label="Simplify repayments to the fewest useful payments"
                      defaultChecked={group.simplify_debts}
                      disabled={!admin}
                    />
                    {admin && (
                      <FormActions
                        error={formError}
                        primary={
                          <Button
                            variant="primary"
                            type="submit"
                            loading={saving}
                            data-testid="group-settings-submit"
                          >
                            Save group settings
                          </Button>
                        }
                      />
                    )}
                  </Stack>
                </form>
              </Card>
            </Section>

            <Section
              title="Members"
              meta={plural(members.length, "person", "people")}
              action={
                <Button
                  size="sm"
                  icon={<UserAddOutlined />}
                  onClick={() => setSheet("add")}
                >
                  Add member
                </Button>
              }
            >
              <Card flush>
                <List aria-label="Members">
                  {members.map((member) => {
                    const self = member.id === user?.id;
                    return (
                      <li key={member.id}>
                        <ListRow
                          leading={<Avatar name={member.name} />}
                          title={self ? `${member.name} (you)` : member.name}
                          meta={
                            member.joined_at
                              ? `Joined ${formatDate(member.joined_at)}`
                              : undefined
                          }
                          trailing={
                            <span className={s.rowActions}>
                              <Badge tone={roleTone(member.role)}>
                                {labelize(member.role)}
                              </Badge>
                              {admin && !self && (
                                <Menu
                                  label={`Actions for ${member.name}`}
                                  items={[
                                    member.role === "ADMIN"
                                      ? {
                                          label: "Make member",
                                          icon: <TeamOutlined />,
                                          onSelect: () =>
                                            void action(
                                              `/api/v1/groups/${id}/members/${member.id}`,
                                              "PATCH",
                                              { role: "MEMBER" },
                                              `${member.name} is now a member.`,
                                            ),
                                        }
                                      : {
                                          label: "Make admin",
                                          icon: <TeamOutlined />,
                                          onSelect: () =>
                                            void action(
                                              `/api/v1/groups/${id}/members/${member.id}`,
                                              "PATCH",
                                              { role: "ADMIN" },
                                              `${member.name} is now an admin.`,
                                            ),
                                        },
                                    "separator",
                                    {
                                      label: "Remove from group",
                                      icon: <UserDeleteOutlined />,
                                      danger: true,
                                      onSelect: () => void removeMember(member),
                                    },
                                  ]}
                                  trigger={({ open: _open, ...props }) => (
                                    <IconButton
                                      label={`Manage ${member.name}`}
                                      icon={<EllipsisOutlined />}
                                      size="sm"
                                      {...props}
                                    />
                                  )}
                                />
                              )}
                            </span>
                          }
                        />
                      </li>
                    );
                  })}
                </List>
              </Card>
            </Section>

            <Section
              title="Invitations"
              meta="Ask a friend to join; they accept from their Invites page"
              action={
                <Button
                  size="sm"
                  icon={<MailOutlined />}
                  onClick={() => setSheet("invite")}
                >
                  Send invitation
                </Button>
              }
            >
              <Card tone="muted">
                <p className={s.note}>
                  Invitations you have sent, and the ones waiting for you, are
                  listed on the{" "}
                  <Button href="/invites" size="sm" variant="ghost">
                    Invites page
                  </Button>
                  .
                </p>
              </Card>
            </Section>

            <Section
              title="Recurring expenses"
              meta={plural(recurring.length, "schedule")}
            >
              <Stack gap={4}>
                <Card>
                  <form onSubmit={createRecurring}>
                    <Stack gap={4}>
                      <FieldRow>
                        <Field label="Description">
                          {(a) => (
                            <Input
                              {...a}
                              name="description"
                              required
                              placeholder="Monthly rent"
                            />
                          )}
                        </Field>
                        <Field label="Amount">
                          {(a) => (
                            <AmountInput
                              {...a}
                              name="amount"
                              currency={group.currency}
                              min=".01"
                              step=".01"
                              required
                            />
                          )}
                        </Field>
                      </FieldRow>
                      <FieldRow>
                        <Field label="Paid by">
                          {(a) => (
                            <Select {...a} name="paid_by">
                              {members.map((member) => (
                                <option key={member.id} value={member.id}>
                                  {member.name}
                                </option>
                              ))}
                            </Select>
                          )}
                        </Field>
                        <Field label="Frequency">
                          {(a) => (
                            <Select {...a} name="frequency">
                              <option>MONTHLY</option>
                              <option>WEEKLY</option>
                              <option>DAILY</option>
                              <option>YEARLY</option>
                            </Select>
                          )}
                        </Field>
                        <Field label="First run">
                          {(a) => (
                            <Input
                              {...a}
                              name="start_date"
                              type="date"
                              defaultValue={todayISO()}
                            />
                          )}
                        </Field>
                      </FieldRow>
                      <FormActions
                        error={recurringError}
                        primary={
                          <Button
                            type="submit"
                            variant="primary"
                            loading={creatingRecurring}
                            data-testid="recurring-submit"
                          >
                            Create schedule
                          </Button>
                        }
                      />
                    </Stack>
                  </form>
                </Card>
                <Card flush>
                  {recurring.length ? (
                    <List aria-label="Recurring expenses">
                      {recurring.map((item) => (
                        <li key={item.id}>
                          <ListRow
                            leading={
                              <span className={s.glyph} aria-hidden>
                                {item.active ? (
                                  <PlayCircleOutlined />
                                ) : (
                                  <PauseCircleOutlined />
                                )}
                              </span>
                            }
                            title={item.description}
                            meta={`${labelize(item.frequency)} · next ${formatDate(item.next_run_at)}`}
                            trailing={
                              <span className={s.rowActions}>
                                <Amount
                                  minor={item.amount}
                                  currency={item.currency}
                                />
                                <Badge
                                  tone={item.active ? "positive" : "warning"}
                                >
                                  {item.active ? "Active" : "Paused"}
                                </Badge>
                                <Menu
                                  label={`Actions for ${item.description}`}
                                  items={[
                                    {
                                      label: item.active ? "Pause" : "Resume",
                                      icon: item.active ? (
                                        <PauseCircleOutlined />
                                      ) : (
                                        <PlayCircleOutlined />
                                      ),
                                      onSelect: () =>
                                        void action(
                                          `/api/v1/recurring/${item.id}`,
                                          "PATCH",
                                          { active: !item.active },
                                          item.active
                                            ? "Schedule paused."
                                            : "Schedule resumed.",
                                        ),
                                    },
                                    "separator",
                                    {
                                      label: "Delete schedule",
                                      icon: <DeleteOutlined />,
                                      danger: true,
                                      onSelect: () =>
                                        void removeRecurring(item),
                                    },
                                  ]}
                                  trigger={({ open: _open, ...props }) => (
                                    <IconButton
                                      label={`${item.description} actions`}
                                      icon={<EllipsisOutlined />}
                                      size="sm"
                                      {...props}
                                    />
                                  )}
                                />
                              </span>
                            }
                          />
                        </li>
                      ))}
                    </List>
                  ) : (
                    <EmptyState
                      title="No schedules yet"
                      text="Rent, subscriptions and other repeating costs can be added automatically."
                    />
                  )}
                </Card>
              </Stack>
            </Section>

            <Section
              title="Spending report"
              meta="All-time ledger totals"
              action={
                <Stack direction="row" gap={2}>
                  <Button
                    size="sm"
                    icon={<DownloadOutlined />}
                    onClick={() =>
                      void apiDownload(
                        `/api/v1/groups/${id}/export.csv`,
                        `${group.name}.csv`,
                      )
                    }
                  >
                    CSV
                  </Button>
                  <Button
                    size="sm"
                    icon={<DownloadOutlined />}
                    onClick={() =>
                      void apiDownload(
                        `/api/v1/groups/${id}/export.json`,
                        `${group.name}.json`,
                      )
                    }
                  >
                    JSON
                  </Button>
                </Stack>
              }
            >
              <Stack gap={4}>
                {stats && (
                  <Card>
                    <Grid min="160px">
                      <Stat
                        label="Total spent"
                        icon={<BarChartOutlined />}
                        value={
                          <Amount
                            minor={stats.total_spent}
                            currency={group.currency}
                          />
                        }
                      />
                      <Stat
                        label="Average expense"
                        value={
                          <Amount
                            minor={stats.average_expense}
                            currency={group.currency}
                          />
                        }
                      />
                      <Stat label="Expenses" value={stats.expense_count} />
                    </Grid>
                  </Card>
                )}
                <Card flush>
                  {stats?.by_category.length ? (
                    <List aria-label="Spending by category">
                      {stats.by_category.map((row) => (
                        <li key={row.category}>
                          <ListRow
                            title={row.category}
                            meta={plural(row.count, "entry", "entries")}
                            trailing={
                              <Amount
                                minor={row.total}
                                currency={group.currency}
                              />
                            }
                          />
                        </li>
                      ))}
                    </List>
                  ) : (
                    <EmptyState
                      title="Nothing to report yet"
                      text="Totals by category appear once expenses are recorded."
                    />
                  )}
                </Card>
              </Stack>
            </Section>

            <Section
              title="Group activity"
              meta={plural(events.length, "recent change")}
            >
              <Card flush>
                {events.length ? (
                  <List aria-label="Group activity">
                    {events.map((event) => (
                      <li key={event.id}>
                        <ListRow
                          title={labelize(event.type)}
                          meta={formatDateTime(event.created_at)}
                        />
                      </li>
                    ))}
                  </List>
                ) : (
                  <EmptyState
                    title="No activity yet"
                    text="Group changes will appear here."
                  />
                )}
              </Card>
            </Section>

            <Section
              title="Danger zone"
              meta="These actions change access to the ledger"
            >
              <Card flush className={s.danger}>
                <List aria-label="Danger zone">
                  {admin && (
                    <li>
                      <ListRow
                        leading={
                          <span className={s.dangerGlyph} aria-hidden>
                            <StopOutlined />
                          </span>
                        }
                        title="Archive group"
                        meta="Hides the group; its history is kept."
                        trailing={
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => void leaveOrRemove("archive")}
                            data-testid="group-archive"
                          >
                            Archive
                          </Button>
                        }
                      />
                    </li>
                  )}
                  {admin && (
                    <li>
                      <ListRow
                        leading={
                          <span className={s.dangerGlyph} aria-hidden>
                            <DeleteOutlined />
                          </span>
                        }
                        title="Delete group"
                        meta="Removes the group and everything in it for everyone."
                        trailing={
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => void leaveOrRemove("delete")}
                            data-testid="group-delete"
                          >
                            Delete
                          </Button>
                        }
                      />
                    </li>
                  )}
                  {myRole !== "OWNER" && (
                    <li>
                      <ListRow
                        leading={
                          <span className={s.dangerGlyph} aria-hidden>
                            <UserDeleteOutlined />
                          </span>
                        }
                        title="Leave group"
                        meta="You lose access until someone adds you again."
                        trailing={
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => void leaveOrRemove("leave")}
                            data-testid="group-leave"
                          >
                            Leave
                          </Button>
                        }
                      />
                    </li>
                  )}
                </List>
              </Card>
            </Section>
          </Stack>
        )
      )}

      {sheet === "add" && (
        <FriendSheet
          title="Add a group member"
          description="Only accepted friends can join this group. They get access right away."
          submitLabel="Add member"
          friends={eligibleFriends}
          onClose={() => setSheet(null)}
          onSubmit={async (friendId) => {
            await apiFetch(`/api/v1/groups/${id}/members`, {
              method: "POST",
              body: JSON.stringify({ user_id: friendId }),
            });
            setSheet(null);
            toast({ message: "Friend added to the group." });
            await reload();
          }}
          fallback="Could not add this friend."
        />
      )}
      {sheet === "invite" && (
        <FriendSheet
          title="Send an invitation"
          description="Your friend can accept or decline from their Invites page."
          submitLabel="Send invitation"
          friends={eligibleFriends}
          onClose={() => setSheet(null)}
          onSubmit={async (friendId) => {
            const friend = friends.find((item) => item.user_id === friendId);
            await apiFetch(`/api/v1/groups/${id}/invites`, {
              method: "POST",
              body: JSON.stringify({ user_id: friendId }),
            });
            setSheet(null);
            toast({
              message: `Invitation sent to ${friend?.name || "your friend"}.`,
            });
          }}
          fallback="Could not send invitation."
        />
      )}
    </>
  );
}

/** One friend picker used for both adding a member and inviting one. */
function FriendSheet({
  title,
  description,
  submitLabel,
  friends,
  onClose,
  onSubmit,
  fallback,
}: {
  title: string;
  description: string;
  submitLabel: string;
  friends: Friend[];
  onClose: () => void;
  onSubmit: (friendId: string) => Promise<void>;
  fallback: string;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const friendId = String(
      new FormData(event.currentTarget).get("friend_id") || "",
    );
    setBusy(true);
    setError("");
    try {
      await onSubmit(friendId);
    } catch (x) {
      setError(x instanceof Error ? x.message : fallback);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet title={title} description={description} onClose={onClose}>
      {friends.length ? (
        <form onSubmit={submit}>
          <Stack gap={4}>
            <Field label="Friend">
              {(a) => (
                <Select {...a} name="friend_id" required data-autofocus>
                  {friends.map((friend) => (
                    <option key={friend.user_id} value={friend.user_id}>
                      {friend.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <FormActions
              error={error}
              primary={
                <Button
                  variant="primary"
                  type="submit"
                  loading={busy}
                  data-testid="friend-submit"
                >
                  {submitLabel}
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
      ) : (
        <EmptyState
          icon={<TeamOutlined />}
          title="All your friends are already in this group"
          text="Add a friend first, then come back to add or invite them."
          action={<Button href="/friends">Go to Friends</Button>}
        />
      )}
    </Sheet>
  );
}
