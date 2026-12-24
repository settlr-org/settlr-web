"use client";
import {
  CheckOutlined,
  CloseOutlined,
  MailOutlined,
  SearchOutlined,
  SendOutlined,
  TeamOutlined,
  UserAddOutlined,
} from "@ant-design/icons";
import { type FormEvent, useState } from "react";
import { PageTitle } from "../../components/shell/AppShell";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  FormActions,
  InlineError,
  Input,
  List,
  ListRow,
  PageHeader,
  Section,
  Sheet,
  SkeletonRows,
  Stack,
  useToast,
} from "../../components/ui";
import { usePageData } from "../../components/usePageData";
import { apiFetch } from "../../lib/api";
import { plural } from "../../lib/format";
import { type Friend, type FriendRequest } from "../../lib/types";
import s from "./page.module.css";

type SearchUser = {
  id: string;
  name: string;
  email?: string;
  avatar_url?: string;
};

export default function Friends() {
  const toast = useToast();
  const [results, setResults] = useState<SearchUser[]>();
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [inviting, setInviting] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const {
    data,
    loading,
    failure,
    reload: load,
  } = usePageData(
    async () => {
      const [f, r] = await Promise.all([
        apiFetch<{ data: Friend[] }>("/api/v1/friends"),
        apiFetch<{ data: FriendRequest[] }>("/api/v1/friends/requests"),
      ]);
      return { friends: f.data, requests: r.data };
    },
    [],
    "Unable to load friends.",
  );
  const friends = data?.friends ?? [];
  const requests = data?.requests ?? [];

  const search = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const q = new FormData(e.currentTarget).get("q");
    setSearching(true);
    setError("");
    try {
      setResults(
        (
          await apiFetch<{ data: SearchUser[] }>(
            `/api/v1/users/search?q=${encodeURIComponent(String(q))}`,
          )
        ).data,
      );
    } catch (x) {
      setError(x instanceof Error ? x.message : "Search failed.");
    } finally {
      setSearching(false);
    }
  };
  const act = async (path: string, done?: string) => {
    setBusy(path);
    setError("");
    try {
      await apiFetch(path, { method: "POST" });
      await load();
      if (done) toast({ message: done });
    } catch (x) {
      setError(x instanceof Error ? x.message : "Action failed.");
    } finally {
      setBusy("");
    }
  };
  const closeInvite = () => {
    setInviting(false);
    setInviteError("");
  };
  const inviteByEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const email = String(new FormData(form).get("email") || "");
    setInviteBusy(true);
    setInviteError("");
    try {
      await apiFetch(`/api/v1/friends/invite`, {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      form.reset();
      toast({ message: `Invitation sent to ${email}.` });
      closeInvite();
    } catch (x) {
      setInviteError(
        x instanceof Error ? x.message : "Could not send invitation.",
      );
    } finally {
      setInviteBusy(false);
    }
  };

  return (
    <>
      <PageTitle title="Friends" />
      <PageHeader
        title="Friends"
        description={
          loading
            ? "People you share ledgers with"
            : plural(friends.length, "friend")
        }
        actions={
          <Button
            variant="primary"
            icon={<MailOutlined />}
            onClick={() => setInviting(true)}
            data-testid="friends-invite"
          >
            Invite by email
          </Button>
        }
      />

      {loading ? (
        <Card flush>
          <SkeletonRows count={4} />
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
          {error && (
            <InlineError message={error} onDismiss={() => setError("")} />
          )}

          <Card>
            <form className={s.search} onSubmit={search} role="search">
              <Field label="Find people by name or email">
                {(a) => (
                  <Input
                    {...a}
                    name="q"
                    type="search"
                    required
                    minLength={2}
                    placeholder="Name or email address"
                  />
                )}
              </Field>
              <Button
                type="submit"
                icon={<SearchOutlined />}
                loading={searching}
                className={s.searchButton}
              >
                Search
              </Button>
            </form>
            {results && (
              <div className={s.results}>
                {results.length ? (
                  <List aria-label="People found">
                    {results.map((u) => {
                      const path = `/api/v1/friends/${u.id}/request`;
                      return (
                        <li key={u.id}>
                          <ListRow
                            leading={
                              <Avatar name={u.name} src={u.avatar_url} />
                            }
                            title={u.name}
                            meta={u.email || "Settlr member"}
                            trailing={
                              <Button
                                size="sm"
                                icon={<UserAddOutlined />}
                                loading={busy === path}
                                onClick={() =>
                                  void act(
                                    path,
                                    `Friend request sent to ${u.name}.`,
                                  )
                                }
                                aria-label={`Add ${u.name}`}
                              >
                                Add
                              </Button>
                            }
                          />
                        </li>
                      );
                    })}
                  </List>
                ) : (
                  <EmptyState
                    title="Nobody matched"
                    text="Try their full name or the email they use on Settlr."
                  />
                )}
              </div>
            )}
          </Card>

          {requests.length > 0 && (
            <Section
              title="Requests"
              meta={
                <Badge tone="brand">
                  {plural(requests.length, "request")} waiting
                </Badge>
              }
            >
              <Card flush>
                <List aria-label="Friend requests">
                  {requests.map((r) => {
                    const accept = `/api/v1/friends/${r.from_user}/accept`;
                    const reject = `/api/v1/friends/${r.from_user}/reject`;
                    return (
                      <li key={r.friendship_id}>
                        <ListRow
                          leading={
                            <Avatar
                              name={r.name}
                              src={r.avatar_url}
                              tone="warm"
                            />
                          }
                          title={r.name}
                          meta="Wants to connect"
                          trailing={
                            <Stack direction="row" gap={2}>
                              <Button
                                size="sm"
                                icon={<CloseOutlined />}
                                loading={busy === reject}
                                disabled={busy === accept}
                                onClick={() => void act(reject)}
                                aria-label={`Reject ${r.name}`}
                              >
                                Decline
                              </Button>
                              <Button
                                size="sm"
                                variant="primary"
                                icon={<CheckOutlined />}
                                loading={busy === accept}
                                disabled={busy === reject}
                                onClick={() =>
                                  void act(
                                    accept,
                                    `You and ${r.name} are now friends.`,
                                  )
                                }
                                aria-label={`Accept ${r.name}`}
                              >
                                Accept
                              </Button>
                            </Stack>
                          }
                        />
                      </li>
                    );
                  })}
                </List>
              </Card>
            </Section>
          )}

          <Section title="Your friends" meta={`${friends.length} connected`}>
            {friends.length ? (
              <Card flush>
                <List aria-label="Your friends">
                  {friends.map((f) => (
                    <li key={f.user_id}>
                      <ListRow
                        href={`/friends/${f.user_id}`}
                        leading={<Avatar name={f.name} src={f.avatar_url} />}
                        title={f.name}
                        meta="Direct expenses and settlements"
                        trailing={<Badge tone="positive">Connected</Badge>}
                      />
                    </li>
                  ))}
                </List>
              </Card>
            ) : (
              <Card>
                <EmptyState
                  icon={<TeamOutlined />}
                  title="No friends yet"
                  text="Search for someone you know and send a friend request, or invite them by email."
                  action={
                    <Button
                      variant="primary"
                      icon={<MailOutlined />}
                      onClick={() => setInviting(true)}
                    >
                      Invite by email
                    </Button>
                  }
                />
              </Card>
            )}
          </Section>
        </Stack>
      )}

      {inviting && (
        <Sheet
          title="Invite by email"
          description="They get a link to join Settlr and connect with you."
          onClose={closeInvite}
        >
          <form onSubmit={inviteByEmail}>
            <Stack gap={4}>
              <Field label="Friend’s email">
                {(a) => (
                  <Input
                    {...a}
                    name="email"
                    type="email"
                    required
                    placeholder="friend@example.com"
                    autoComplete="email"
                    data-autofocus
                  />
                )}
              </Field>
              <FormActions
                error={inviteError}
                primary={
                  <Button
                    variant="primary"
                    type="submit"
                    icon={<SendOutlined />}
                    loading={inviteBusy}
                  >
                    Send invitation
                  </Button>
                }
                secondary={
                  <Button type="button" onClick={closeInvite}>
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
