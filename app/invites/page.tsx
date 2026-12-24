"use client";
import { FormEvent, useEffect, useState } from "react";
import { usePageData } from "../../components/usePageData";
import { MailOutlined, SendOutlined, TeamOutlined } from "@ant-design/icons";
import Link from "../../components/HoverLink";
import { useRouter } from "next/navigation";
import { AppShell } from "../../components/AppShell";
import {
  Empty,
  ErrorState,
  Loading,
  LoadError,
  Panel,
  PanelTitle,
} from "../../components/UI";
import { apiFetch } from "../../lib/api";
import { Friend, Group } from "../../lib/types";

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
  const [sent, setSent] = useState("");
  const [error, setError] = useState("");
  const [accepting, setAccepting] = useState("");
  const [dismissed, setDismissed] = useState<string[]>([]);
  const router = useRouter();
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
    setError("");
    try {
      await apiFetch(`/api/v1/groups/${groupId}/invites`, {
        method: "POST",
        body: JSON.stringify({ user_id: friendId }),
      });
      setSent(`Invitation sent to ${friend?.name || "your friend"}.`);
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not send invitation.");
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
    <AppShell
      title="Invitations"
      eyebrow="BRING PEOPLE IN"
      description="Invite accepted friends and keep pending group invitations together."
    >
      {loading ? (
        <Loading />
      ) : failure ? (
        <LoadError
          failure={failure}
          retry={load}
          backHref="/overview"
          backLabel="Back to Home"
        />
      ) : (
        <div className="two-column">
          <Panel>
            <PanelTitle
              title="Invite a friend"
              meta="Accepted friends receive a secure link that expires in seven days"
            />
            {error && <ErrorState message={error} retry={load} />}
            {sent && (
              <p className="success-note" role="status">
                {sent}
              </p>
            )}
            {groups.length ? (
              <form className="stack-form" onSubmit={invite}>
                <label>
                  Group
                  <select
                    value={groupId}
                    onChange={(event) => setGroupId(event.target.value)}
                  >
                    {groups.map((group) => (
                      <option key={group.id} value={group.id}>
                        {group.name}
                      </option>
                    ))}
                  </select>
                </label>
                {friends.length ? (
                  <>
                    <label>
                      Friend
                      <select name="friend_id" required>
                        {friends.map((friend) => (
                          <option key={friend.user_id} value={friend.user_id}>
                            {friend.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button className="button primary">
                      <SendOutlined /> Send invitation
                    </button>
                  </>
                ) : (
                  <Empty
                    icon={<TeamOutlined />}
                    text="Add a friend before sending a group invitation."
                    action={
                      <Link className="button" href="/friends">
                        Go to friends
                      </Link>
                    }
                  />
                )}
              </form>
            ) : (
              <Empty
                icon={<TeamOutlined />}
                text="Create a group before inviting people."
                action={
                  <Link className="button primary" href="/groups?create=1">
                    Create group
                  </Link>
                }
              />
            )}
          </Panel>
          <Panel>
            <PanelTitle
              title="Invitations for you"
              meta={`${received.length} awaiting your response`}
            />
            {received.map((invite) => (
              <article className="invite-line" key={invite.id}>
                <span>
                  <MailOutlined />
                </span>
                <div>
                  <strong>{invite.group_name}</strong>
                  <p>
                    {invite.inviter_name
                      ? `From ${invite.inviter_name} · sent to ${invite.email}`
                      : `Sent to ${invite.email}`}
                  </p>
                </div>
                <div className="invite-actions">
                  <button
                    className="button"
                    disabled={accepting === invite.id}
                    onClick={() => void decline(invite.id)}
                  >
                    Decline
                  </button>
                  <button
                    className="button primary"
                    disabled={accepting === invite.id}
                    onClick={() => void accept(invite.id)}
                  >
                    {accepting === invite.id ? "Joining…" : "Accept"}
                  </button>
                </div>
              </article>
            ))}
            {!received.length && (
              <Empty
                icon={<MailOutlined />}
                text="Group invitations sent to your email will appear here."
              />
            )}
          </Panel>
        </div>
      )}
    </AppShell>
  );
}
