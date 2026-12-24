"use client";
import { useState } from "react";
import { usePageData } from "../../components/usePageData";
import {
  BellOutlined,
  CheckOutlined,
  DollarOutlined,
  SwapOutlined,
  TeamOutlined,
} from "@ant-design/icons";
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
import { Notification } from "../../lib/types";
import { formatDateTime } from "../../lib/dates";
export default function Notifications() {
  const [error, setError] = useState("");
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
    await apiFetch(
      id
        ? `/api/v1/notifications/${id}/read`
        : "/api/v1/notifications/read-all",
      { method: "POST" },
    );
    await load();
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
    <AppShell
      title="Notifications"
      eyebrow="INBOX"
      description="Invites, expenses, settlements, and requests that need your attention."
      actions={
        unread ? (
          <button className="button" onClick={() => void read()}>
            <CheckOutlined /> Mark all read
          </button>
        ) : undefined
      }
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
        <Panel>
          <PanelTitle title="Inbox" meta={`${unread} unread`} />
          {error && <ErrorState message={error} retry={load} />}
          <div className="notification-list">
            {data.map((n) => (
              <button
                key={n.id}
                className={
                  n.read_at ? "notification-row" : "notification-row unread"
                }
                onClick={() => !n.read_at && void read(n.id)}
              >
                <span>{icon(n.type)}</span>
                <div>
                  <h3>{n.title}</h3>
                  <p>{n.body}</p>
                  <small>{formatDateTime(n.created_at)}</small>
                </div>
                {!n.read_at && <i />}
              </button>
            ))}
          </div>
          {!data.length && (
            <Empty
              icon={<BellOutlined />}
              title="Your inbox is clear"
              text="New expense, friend, invite, and settlement updates will appear here."
            />
          )}
        </Panel>
      )}
    </AppShell>
  );
}
