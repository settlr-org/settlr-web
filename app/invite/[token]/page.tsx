"use client";
import { CheckOutlined, MailOutlined } from "@ant-design/icons";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession } from "../../../components/SessionProvider";
import { PageTitle } from "../../../components/shell/AppShell";
import {
  Button,
  Card,
  InlineError,
  PageHeader,
  Skeleton,
  Stack,
} from "../../../components/ui";
import { ApiError, apiFetch } from "../../../lib/api";
import s from "./page.module.css";

export default function AcceptInvitation() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { user, loading } = useSession();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const destination = `/invite/${encodeURIComponent(token)}`;
  useEffect(() => {
    if (!loading && !user)
      router.replace(`/login?next=${encodeURIComponent(destination)}`);
  }, [destination, loading, router, user]);
  const accept = async () => {
    if (!user) return;
    setBusy(true);
    setError("");
    try {
      try {
        const result = await apiFetch<{ group_id: string }>(
          `/api/v1/invites/${encodeURIComponent(token)}/accept`,
          { method: "POST" },
        );
        router.replace(`/groups/${result.group_id}`);
      } catch (groupError) {
        if (!(groupError instanceof ApiError) || groupError.status !== 404)
          throw groupError;
        const result = await apiFetch<{ user_id: string }>(
          `/api/v1/friend-invites/${encodeURIComponent(token)}/accept`,
          { method: "POST" },
        );
        router.replace(`/friends/${result.user_id}`);
      }
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not accept invitation.");
      setBusy(false);
    }
  };
  return (
    <>
      <PageTitle title="Settlr invitation" />
      <div className={s.wrap}>
        <PageHeader
          eyebrow="You’re invited"
          title="Ready to join?"
          description="The invitation must match the email on your Settlr account."
        />
        <Card hero>
          {loading || !user ? (
            <Stack gap={3} align="center">
              <Skeleton width={56} height={56} circle />
              <Skeleton width="70%" height={16} />
              <Skeleton width="50%" height={44} />
            </Stack>
          ) : (
            <Stack gap={4} align="center" className={s.body}>
              <span className={s.glyph} aria-hidden>
                <MailOutlined />
              </span>
              <p className={s.copy}>
                Accepting adds you to the group and keeps you connected with the
                person who invited you. You are signed in as{" "}
                <strong>{user.email}</strong>.
              </p>
              {error && (
                <InlineError message={error} onDismiss={() => setError("")} />
              )}
              <Button
                variant="primary"
                size="lg"
                icon={<CheckOutlined />}
                loading={busy}
                onClick={() => void accept()}
                data-testid="invite-accept"
              >
                {busy ? "Joining…" : "Accept invitation"}
              </Button>
              <Button variant="ghost" href="/overview">
                Not now
              </Button>
            </Stack>
          )}
        </Card>
      </div>
    </>
  );
}
