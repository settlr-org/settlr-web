"use client";
import { DollarOutlined, UnorderedListOutlined } from "@ant-design/icons";
import { useState } from "react";
import { PageTitle } from "../../components/shell/AppShell";
import {
  Amount,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  List,
  ListRow,
  PageHeader,
  SkeletonRows,
} from "../../components/ui";
import { usePageData } from "../../components/usePageData";
import { apiFetch } from "../../lib/api";
import { formatDate, formatDateTime } from "../../lib/dates";
import { plural } from "../../lib/format";
import { type Event, type Group, labelize, money } from "../../lib/types";
import s from "./page.module.css";

const titleOf = (e: Event) =>
  typeof e.payload?.description === "string"
    ? e.payload.description
    : labelize(e.type);

export default function Activity() {
  const [selected, setSelected] = useState<Event>();
  const {
    data: feed,
    loading,
    failure,
    reload: load,
  } = usePageData(
    async () => {
      const [events, groupData] = await Promise.all([
        apiFetch<{ data: Event[] }>("/api/v1/activity?limit=100"),
        apiFetch<{ data: Group[] }>("/api/v1/groups"),
      ]);
      return { events: events.data, groups: groupData.data };
    },
    [],
    "Unable to load activity.",
  );
  const data = feed?.events ?? [];
  const groups = feed?.groups ?? [];
  const groupName = (e: Event) =>
    groups.find((group) => group.id === e.group_id)?.name ||
    (e.group_id ? "Group unavailable" : "Personal activity");
  return (
    <>
      <PageTitle title="Activity" />
      <PageHeader
        title="Activity"
        description={
          loading
            ? "Every shared-money change, newest first"
            : plural(data.length, "recent event")
        }
      />
      {loading ? (
        <Card flush>
          <SkeletonRows count={6} />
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
      ) : data.length ? (
        <Card flush>
          <List aria-label="All activity">
            {data.map((e) => (
              <li key={e.id}>
                <ListRow
                  onClick={() => setSelected(e)}
                  selected={selected?.id === e.id}
                  leading={
                    <span className={s.cover} aria-hidden>
                      <DollarOutlined />
                    </span>
                  }
                  title={titleOf(e)}
                  meta={activityMeta(e)}
                  trailing={
                    <time className={s.time} dateTime={e.created_at}>
                      {formatDateTime(e.created_at)}
                    </time>
                  }
                  chevron
                />
              </li>
            ))}
          </List>
        </Card>
      ) : (
        <Card>
          <EmptyState
            icon={<UnorderedListOutlined />}
            title="No activity yet"
            text="Your expenses, settlements, comments, and group changes will appear here."
          />
        </Card>
      )}
      {selected && (
        <Dialog
          title={titleOf(selected)}
          description="Activity details"
          onClose={() => setSelected(undefined)}
          actions={
            <Button full onClick={() => setSelected(undefined)}>
              Close
            </Button>
          }
        >
          <dl className={s.details}>
            <dt>When</dt>
            <dd>{formatDateTime(selected.created_at)}</dd>
            <dt>Type</dt>
            <dd>{labelize(selected.type)}</dd>
            <dt>Group</dt>
            <dd>{groupName(selected)}</dd>
            {typeof selected.payload?.amount === "number" && (
              <>
                <dt>Amount</dt>
                <dd>
                  <Amount
                    minor={selected.payload.amount}
                    currency={
                      typeof selected.payload.currency === "string"
                        ? selected.payload.currency
                        : "NPR"
                    }
                  />
                </dd>
              </>
            )}
            {typeof selected.payload?.notes === "string" &&
              selected.payload.notes && (
                <>
                  <dt>Notes</dt>
                  <dd>{selected.payload.notes}</dd>
                </>
              )}
          </dl>
        </Dialog>
      )}
    </>
  );
}

/** Second line of an activity row: the event type, unless the title already is the type. */
function activityMeta(e: Event): string {
  const hasTitle = typeof e.payload?.description === "string";
  if (hasTitle) return labelize(e.type);
  const amount = e.payload?.amount;
  const currency = e.payload?.currency;
  return typeof amount === "number"
    ? money(amount, typeof currency === "string" ? currency : undefined)
    : formatDate(e.created_at);
}
