"use client";
import {
  BellOutlined,
  CheckOutlined,
  DollarOutlined,
  SwapOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import { useState } from "react";
import { PageTitle } from "../../components/shell/AppShell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconTile,
  InlineError,
  List,
  ListRow,
  PageHeader,
  SkeletonRows,
} from "../../components/ui";
import { usePageData } from "../../components/usePageData";
import { apiFetch } from "../../lib/api";
import { formatDateTime } from "../../lib/dates";
import { type Notification } from "../../lib/types";
import s from "./page.module.css";

export default function Notifications() {
  const [error, setError] = useState("");
  const [marking, setMarking] = useState(false);
  const {
    data: inbox,
    loading,
    failure,
    reload: load,
  } = usePageData(
    () =>
      apiFetch<{ data: Notification[]; unread_count: number }>(
        "/api/v1/notifications?limit=100",
      ),
    [],
    "Unable to load notifications.",
  );
  const data = inbox?.data ?? [];
  const unread = inbox?.unread_count ?? 0;
  const read = async (id?: string) => {
    setError("");
    if (!id) setMarking(true);
    try {
      await apiFetch(
        id
          ? `/api/v1/notifications/${id}/read`
          : "/api/v1/notifications/read-all",
        { method: "POST" },
      );
      await load();
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not update the inbox.");
    } finally {
      setMarking(false);
    }
  };
  const icon = (type: string) =>
    type.includes("FRIEND") ? (
      <TeamOutlined />
    ) : type.includes("SETTLEMENT") ? (
      <SwapOutlined />
    ) : (
      <DollarOutlined />
    );
  return (
    <>
      <PageTitle title="Notifications" />
      <PageHeader
        title="Notifications"
        description={
          loading
            ? "Invites, expenses, settlements and requests"
            : unread
              ? `${unread} unread`
              : "You’re all caught up"
        }
        actions={
          unread ? (
            <Button
              icon={<CheckOutlined />}
              loading={marking}
              onClick={() => void read()}
              data-testid="notifications-read-all"
            >
              Mark all read
            </Button>
          ) : undefined
        }
      />
      {loading ? (
        <Card flush>
          <SkeletonRows count={5} />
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
        <Card flush>
          {error && (
            <InlineError message={error} onDismiss={() => setError("")} />
          )}
          {data.length ? (
            <List aria-label="Inbox">
              {data.map((n) => (
                <li key={n.id}>
                  <ListRow
                    className={n.read_at ? undefined : s.unread}
                    onClick={n.read_at ? undefined : () => void read(n.id)}
                    leading={
                      <IconTile
                        icon={icon(n.type)}
                        tone={n.read_at ? "muted" : "brand"}
                      />
                    }
                    title={n.title}
                    meta={`${n.body} · ${formatDateTime(n.created_at)}`}
                    trailing={
                      n.read_at ? undefined : <Badge tone="brand">New</Badge>
                    }
                    aria-label={
                      n.read_at ? undefined : `${n.title}. Mark as read`
                    }
                  />
                </li>
              ))}
            </List>
          ) : (
            <EmptyState
              icon={<BellOutlined />}
              title="Your inbox is clear"
              text="New expense, friend, invite, and settlement updates will appear here."
            />
          )}
        </Card>
      )}
    </>
  );
}
