"use client";
import { MailOutlined, SendOutlined, TeamOutlined } from "@ant-design/icons";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { PageTitle } from "../../components/shell/AppShell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  FormActions,
  InlineError,
  List,
  ListRow,
  PageHeader,
  Section,
  Select,
  SkeletonRows,
  Stack,
  useToast,
} from "../../components/ui";
import { usePageData } from "../../components/usePageData";
import { apiFetch } from "../../lib/api";
import { formatDate } from "../../lib/dates";
import { plural } from "../../lib/format";
import { type Friend, type Group } from "../../lib/types";
import s from "./page.module.css";

type Invite = {
  id: string;
  group_id: string;
  group_name: string;
  email: string;
  created_at: string;
  inviter_name?: string;
};

export default function Invitations() {
  const [groupId, setGroupId] = useState("");
  const [formError, setFormError] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [accepting, setAccepting] = useState("");
  const [dismissed, setDismissed] = useState<string[]>([]);
  const router = useRouter();
  const toast = useToast();
  const {
    data,
    loading,
    failure,
    reload: load,
  } = usePageData(
    async () => {
      const [g, f, i] = await Promise.all([
        apiFetch<{ data: Group[] }>("/api/v1/groups"),
        apiFetch<{ data: Friend[] }>("/api/v1/friends"),
        apiFetch<{ data: Invite[] }>("/api/v1/invites"),
      ]);
      return { groups: g.data, friends: f.data, invites: i.data };
    },
    [],
    "Could not load invitations.",
  );
  const groups = data?.groups ?? [];
  const friends = data?.friends ?? [];
  const received = (data?.invites ?? []).filter(
    (invite) => !dismissed.includes(invite.id),
  );
  const firstGroup = groups[0]?.id || "";
  useEffect(() => {
    if (firstGroup) setGroupId((current) => current || firstGroup);
  }, [firstGroup]);

  const invite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const friendId = String(
      new FormData(event.currentTarget).get("friend_id") || "",
    );
    const friend = friends.find((item) => item.user_id === friendId);
    setFormError("");
    setSending(true);
    try {
      await apiFetch(`/api/v1/groups/${groupId}/invites`, {
        method: "POST",
        body: JSON.stringify({ user_id: friendId }),
      });
      toast({
        message: `Invitation sent to ${friend?.name || "your friend"}.`,
      });
    } catch (x) {
      setFormError(
        x instanceof Error ? x.message : "Could not send invitation.",
      );
    } finally {
      setSending(false);
    }
  };
  const decline = async (inviteId: string) => {
    setError("");
    setAccepting(inviteId);
    try {
      await apiFetch(`/api/v1/invites/id/${inviteId}/decline`, {
        method: "POST",
      });
      setDismissed((list) => [...list, inviteId]);
      toast({ message: "Invitation declined." });
    } catch (x) {
      setError(
        x instanceof Error ? x.message : "Could not decline invitation.",
      );
    } finally {
      setAccepting("");
    }
  };
  const accept = async (inviteId: string) => {
    setError("");
    setAccepting(inviteId);
    try {
      const result = await apiFetch<{ group_id: string }>(
        `/api/v1/invites/id/${inviteId}/accept`,
        { method: "POST" },
      );
      router.push(`/groups/${result.group_id}`);
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not accept invitation.");
      setAccepting("");
    }
  };

  return (
    <>
      <PageTitle title="Invitations" />
      <PageHeader
        title="Invitations"
        description={
          loading
            ? "Group invitations, sent and received"
            : `${plural(received.length, "invitation")} awaiting your response`
        }
      />

      {loading ? (
        <Card flush>
          <SkeletonRows count={3} />
        </Card>
      ) : failure ? (
        <Card>
          <ErrorState
            message={failure.message}
            retry={failure.kind === "retry" ? load : undefined}
            back={
              failure.kind === "missing"
                ? { href: "/overview", label: "Back to Home" }
                : undefined
            }
          />
        </Card>
      ) : (
        <Stack gap={5}>
          <Section
            title="Invitations for you"
            meta={
              received.length ? (
                <Badge tone="brand">{received.length} waiting</Badge>
              ) : (
                "Nothing waiting"
              )
            }
          >
            <Card flush>
              {error && (
                <InlineError message={error} onDismiss={() => setError("")} />
              )}
              {received.length ? (
                <List aria-label="Invitations for you">
                  {received.map((invite) => (
                    <li key={invite.id}>
                      <ListRow
                        leading={
                          <span className={s.cover} aria-hidden>
                            <MailOutlined />
                          </span>
                        }
                        title={invite.group_name}
                        meta={`${
                          invite.inviter_name
                            ? `From ${invite.inviter_name} · sent to ${invite.email}`
                            : `Sent to ${invite.email}`
                        } · ${formatDate(invite.created_at)}`}
                        trailing={
                          <Stack direction="row" gap={2}>
                            <Button
                              size="sm"
                              disabled={accepting === invite.id}
                              onClick={() => void decline(invite.id)}
                              aria-label={`Decline invitation to ${invite.group_name}`}
                            >
                              Decline
                            </Button>
                            <Button
                              size="sm"
                              variant="primary"
                              loading={accepting === invite.id}
                              onClick={() => void accept(invite.id)}
                              aria-label={`Accept invitation to ${invite.group_name}`}
                            >
                              {accepting === invite.id ? "Joining…" : "Accept"}
                            </Button>
                          </Stack>
                        }
                      />
                    </li>
                  ))}
                </List>
              ) : (
                <EmptyState
                  icon={<MailOutlined />}
                  title="No invitations"
                  text="Group invitations sent to your email will appear here."
                />
              )}
            </Card>
          </Section>

          <Section
            title="Invite a friend to a group"
            meta="Accepted friends receive a secure link that expires in seven days"
          >
            <Card>
              {groups.length ? (
                friends.length ? (
                  <form onSubmit={invite} className={s.form}>
                    <Stack gap={4}>
                      <Field label="Group">
                        {(a) => (
                          <Select
                            {...a}
                            name="group_id"
                            value={groupId}
                            onChange={(event) => setGroupId(event.target.value)}
                          >
                            {groups.map((group) => (
                              <option key={group.id} value={group.id}>
                                {group.name}
                              </option>
                            ))}
                          </Select>
                        )}
                      </Field>
                      <Field label="Friend">
                        {(a) => (
                          <Select {...a} name="friend_id" required>
                            {friends.map((friend) => (
                              <option
                                key={friend.user_id}
                                value={friend.user_id}
                              >
                                {friend.name}
                              </option>
                            ))}
                          </Select>
                        )}
                      </Field>
                      <FormActions
                        error={formError}
                        primary={
                          <Button
                            variant="primary"
                            type="submit"
                            icon={<SendOutlined />}
                            loading={sending}
                          >
                            Send invitation
                          </Button>
                        }
                      />
                    </Stack>
                  </form>
                ) : (
                  <EmptyState
                    icon={<TeamOutlined />}
                    title="No friends to invite"
                    text="Add a friend before sending a group invitation."
                    action={<Button href="/friends">Go to friends</Button>}
                  />
                )
              ) : (
                <EmptyState
                  icon={<TeamOutlined />}
                  title="No groups yet"
                  text="Create a group before inviting people."
                  action={
                    <Button variant="primary" href="/groups?create=1">
                      Create group
                    </Button>
                  }
                />
              )}
            </Card>
          </Section>
        </Stack>
      )}
    </>
  );
}
