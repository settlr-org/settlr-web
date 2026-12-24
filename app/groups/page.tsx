"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "../../components/HoverLink";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AppstoreOutlined,
  HomeOutlined,
  PlusOutlined,
  RightOutlined,
  RocketOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import { AppShell } from "../../components/AppShell";
import {
  Empty,
  ErrorState,
  Loading,
  LoadError,
  Modal,
  Panel,
  PanelTitle,
} from "../../components/UI";
import { apiFetch, readApiCache } from "../../lib/api";
import { Balance, Group, money } from "../../lib/types";
import { type LoadFailure, toLoadFailure } from "../../lib/errors";
import { plural } from "../../lib/format";
export default function Groups() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const cachedGroups = readApiCache<{ data: Group[] }>("/api/v1/groups");
  const cachedBalance = readApiCache<Balance>("/api/v1/me/balances");
  const warm = Boolean(cachedGroups && cachedBalance);
  const [groups, setGroups] = useState<Group[]>(cachedGroups?.data ?? []);
  const [balance, setBalance] = useState<Balance | undefined>(cachedBalance);
  const [loading, setLoading] = useState(!warm);
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [loadFailure, setLoadFailure] = useState<LoadFailure | null>(null);
  const load = useCallback(async () => {
    if (!warm) setLoading(true);
    try {
      setLoadFailure(null);
      const [g, b] = await Promise.all([
        apiFetch<{ data: Group[] }>("/api/v1/groups"),
        apiFetch<Balance>("/api/v1/me/balances"),
      ]);
      setGroups(g.data);
      setBalance(b);
    } catch (x) {
      setLoadFailure(toLoadFailure(x, "Unable to load groups."));
    } finally {
      setLoading(false);
    }
  }, [warm]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (searchParams.get("create") === "1") setShow(true);
  }, [searchParams]);
  const closeShow = () => {
    setShow(false);
    if (searchParams.get("create") === "1") router.replace("/groups");
  };
  const create = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    try {
      await apiFetch<{ id: string }>("/api/v1/groups", {
        method: "POST",
        body: JSON.stringify({
          name: data.get("name"),
          description: data.get("description"),
          currency: data.get("currency"),
          group_type: data.get("group_type"),
          information: data.get("information"),
        }),
      });
      if (searchParams.get("create") === "1") router.replace("/groups");
      setShow(false);
      await load();
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not create the group.");
    }
  };
  return (
    <AppShell
      title="Groups"
      eyebrow="SHARED LEDGERS"
      description="A home for every trip, household, event, and friendship."
      actions={
        <button className="button primary" onClick={() => setShow(true)}>
          <PlusOutlined /> New group
        </button>
      }
    >
      {loading ? (
        <Loading />
      ) : loadFailure ? (
        <LoadError
          failure={loadFailure}
          retry={load}
          backHref="/overview"
          backLabel="Back to Home"
        />
      ) : (
        <Panel>
          <PanelTitle
            title="Your groups"
            meta={`${plural(groups.length, "active ledger")}`}
            action={<span className="status-pill">Active</span>}
          />
          {error && <ErrorState message={error} retry={load} />}
          <div className="groups-list">
            {groups.map((g) => {
              const b = balance?.data.find((x) => x.group_id === g.id);
              const Icon =
                g.group_type === "HOME"
                  ? HomeOutlined
                  : g.group_type === "TRIP"
                    ? RocketOutlined
                    : g.group_type === "COUPLE"
                      ? TeamOutlined
                      : AppstoreOutlined;
              return (
                <Link
                  href={`/groups/${g.id}`}
                  className="group-list-card"
                  key={g.id}
                >
                  <span className="group-cover">
                    <Icon />
                  </span>
                  <div>
                    <p>
                      {g.group_type || "GROUP"} · {g.currency}
                    </p>
                    <h2>{g.name}</h2>
                    <span>
                      {g.description || "A shared ledger for your group."}
                    </span>
                  </div>
                  <div className="group-position">
                    <small>
                      {(b?.balance ?? 0) < 0
                        ? "YOU OWE"
                        : (b?.balance ?? 0) > 0
                          ? "YOU ARE OWED"
                          : "SETTLED"}
                    </small>
                    <strong className={(b?.balance ?? 0) < 0 ? "negative" : ""}>
                      {money(Math.abs(b?.balance ?? 0), g.currency)}
                    </strong>
                  </div>
                  <RightOutlined />
                </Link>
              );
            })}
          </div>
          {!groups.length && (
            <Empty
              icon={<TeamOutlined />}
              title="No groups yet"
              text="Create your first shared ledger, then invite people and add expenses."
              action={
                <button
                  className="button primary"
                  onClick={() => setShow(true)}
                >
                  <PlusOutlined /> Create a group
                </button>
              }
            />
          )}
        </Panel>
      )}
      {show && (
        <Modal
          title="Create a new group"
          subtitle="Choose a clear name and currency. You can invite people next."
          onClose={closeShow}
        >
          <form onSubmit={create}>
            <label>
              Group name
              <input
                name="name"
                required
                maxLength={100}
                placeholder="Pokhara weekend"
              />
            </label>
            <label>
              Description
              <input name="description" placeholder="What is this group for?" />
            </label>
            <div className="form-grid">
              <label>
                Currency
                <select name="currency" defaultValue="NPR">
                  <option>NPR</option>
                  <option>USD</option>
                  <option>EUR</option>
                  <option>GBP</option>
                  <option>INR</option>
                  <option>AUD</option>
                  <option>CAD</option>
                </select>
              </label>
              <label>
                Group type
                <select name="group_type" defaultValue="OTHER">
                  <option value="TRIP">Trip</option>
                  <option value="HOME">Home</option>
                  <option value="COUPLE">Couple</option>
                  <option value="EVENT">Event</option>
                  <option value="OTHER">Other</option>
                </select>
              </label>
            </div>
            <label>
              Group information
              <textarea
                name="information"
                placeholder="House rules, payment details, or useful context"
              />
            </label>
            <button className="button primary full">Create group</button>
          </form>
        </Modal>
      )}
    </AppShell>
  );
}
