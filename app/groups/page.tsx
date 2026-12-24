"use client";
import {
  AppstoreOutlined,
  HeartOutlined,
  HomeOutlined,
  PlusOutlined,
  RocketOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { PageTitle } from "../../components/shell/AppShell";
import {
  Amount,
  Badge,
  Button,
  Card,
  Chip,
  ChipRow,
  EmptyState,
  ErrorState,
  Field,
  FieldRow,
  FormActions,
  Input,
  List,
  ListRow,
  PageHeader,
  Select,
  Sheet,
  SkeletonRows,
  Stack,
  Textarea,
  useToast,
} from "../../components/ui";
import { usePageData } from "../../components/usePageData";
import { apiFetch, readApiCache } from "../../lib/api";
import { plural } from "../../lib/format";
import { type Balance, type Group } from "../../lib/types";
import s from "./page.module.css";

const types: { id: string; label: string; icon: typeof HomeOutlined }[] = [
  { id: "TRIP", label: "Trip", icon: RocketOutlined },
  { id: "HOME", label: "Home", icon: HomeOutlined },
  { id: "COUPLE", label: "Couple", icon: HeartOutlined },
  { id: "EVENT", label: "Event", icon: TeamOutlined },
  { id: "OTHER", label: "Other", icon: AppstoreOutlined },
];
const typeOf = (id?: string) => types.find((t) => t.id === id) ?? types[4];

export default function Groups() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const cachedGroups = readApiCache<{ data: Group[] }>("/api/v1/groups");
  const cachedBalance = readApiCache<Balance>("/api/v1/me/balances");
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState("ALL");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { data, loading, failure, reload } = usePageData(
    async () => {
      const [g, b] = await Promise.all([
        apiFetch<{ data: Group[] }>("/api/v1/groups"),
        apiFetch<Balance>("/api/v1/me/balances"),
      ]);
      return { groups: g.data, balance: b };
    },
    [],
    "Unable to load groups.",
    {
      initial:
        cachedGroups && cachedBalance
          ? { groups: cachedGroups.data, balance: cachedBalance }
          : undefined,
    },
  );
  const groups = data?.groups ?? [];
  const shown =
    filter === "ALL"
      ? groups
      : groups.filter((g) => (g.group_type || "OTHER") === filter);
  const balanceOf = (id: string) =>
    data?.balance?.data.find((x) => x.group_id === id)?.balance ?? 0;

  useEffect(() => {
    if (searchParams.get("create") === "1") setCreating(true);
  }, [searchParams]);
  const closeCreate = () => {
    setCreating(false);
    setError("");
    if (searchParams.get("create") === "1") router.replace("/groups");
  };
  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const created = await apiFetch<{ id: string }>("/api/v1/groups", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          description: form.get("description"),
          currency: form.get("currency"),
          group_type: form.get("group_type"),
          information: form.get("information"),
        }),
      });
      toast({ message: "Group created. Invite people next." });
      closeCreate();
      router.push(`/groups/${created.id}`);
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not create the group.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageTitle title="Groups" />
      <PageHeader
        title="Groups"
        description={
          loading
            ? "Your shared ledgers"
            : `${plural(groups.length, "shared ledger")}`
        }
        actions={
          <Button
            variant="primary"
            icon={<PlusOutlined />}
            onClick={() => setCreating(true)}
            data-testid="groups-create"
          >
            New group
          </Button>
        }
      >
        {groups.length > 3 && (
          <ChipRow label="Filter by type" className={s.filters}>
            <Chip selected={filter === "ALL"} onClick={() => setFilter("ALL")}>
              All
            </Chip>
            {types
              .filter((t) =>
                groups.some((g) => (g.group_type || "OTHER") === t.id),
              )
              .map((t) => (
                <Chip
                  key={t.id}
                  selected={filter === t.id}
                  onClick={() => setFilter(t.id)}
                >
                  {t.label}
                </Chip>
              ))}
          </ChipRow>
        )}
      </PageHeader>

      {loading ? (
        <Card flush>
          <SkeletonRows count={4} />
        </Card>
      ) : failure ? (
        <Card>
          <ErrorState
            message={failure.message}
            retry={failure.kind === "retry" ? reload : undefined}
            back={
              failure.kind === "missing"
                ? { href: "/overview", label: "Back to Home" }
                : undefined
            }
          />
        </Card>
      ) : !groups.length ? (
        <Card>
          <EmptyState
            icon={<TeamOutlined />}
            title="No groups yet"
            text="Create your first shared ledger, then invite people and add expenses."
            action={
              <Button
                variant="primary"
                icon={<PlusOutlined />}
                onClick={() => setCreating(true)}
              >
                Create a group
              </Button>
            }
          />
        </Card>
      ) : (
        <Card flush>
          <List aria-label="Your groups">
            {shown.map((g) => {
              const type = typeOf(g.group_type);
              const Icon = type.icon;
              const balance = balanceOf(g.id);
              return (
                <li key={g.id}>
                  <ListRow
                    href={`/groups/${g.id}`}
                    leading={
                      <span className={s.cover} aria-hidden>
                        <Icon />
                      </span>
                    }
                    title={g.name}
                    meta={`${type.label} · ${g.currency}${g.description ? ` · ${g.description}` : ""}`}
                    trailing={
                      <>
                        <Amount
                          minor={balance}
                          currency={g.currency}
                          tone="auto"
                          sign="always"
                        />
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
                      </>
                    }
                  />
                </li>
              );
            })}
          </List>
          {!shown.length && (
            <EmptyState
              title={`No ${typeOf(filter).label.toLowerCase()} groups`}
              text="Try another filter."
            />
          )}
        </Card>
      )}

      {creating && (
        <Sheet
          title="New group"
          description="Choose a clear name and currency. You can invite people next."
          onClose={closeCreate}
        >
          <form onSubmit={create} id="create-group">
            <Stack gap={4}>
              <Field label="Group name">
                {(a) => (
                  <Input
                    {...a}
                    name="name"
                    required
                    maxLength={100}
                    placeholder="Pokhara weekend"
                    data-autofocus
                  />
                )}
              </Field>
              <Field label="Description" optional>
                {(a) => (
                  <Input
                    {...a}
                    name="description"
                    placeholder="What is this group for?"
                  />
                )}
              </Field>
              <FieldRow>
                <Field label="Currency">
                  {(a) => (
                    <Select {...a} name="currency" defaultValue="NPR">
                      {["NPR", "USD", "EUR", "GBP", "INR", "AUD", "CAD"].map(
                        (c) => (
                          <option key={c}>{c}</option>
                        ),
                      )}
                    </Select>
                  )}
                </Field>
                <Field label="Group type">
                  {(a) => (
                    <Select {...a} name="group_type" defaultValue="OTHER">
                      {types.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              </FieldRow>
              <Field
                label="Group information"
                optional
                hint="House rules, payment details, or useful context"
              >
                {(a) => <Textarea {...a} name="information" />}
              </Field>
              <FormActions
                error={error}
                primary={
                  <Button
                    variant="primary"
                    type="submit"
                    loading={busy}
                    data-testid="group-submit"
                  >
                    Create group
                  </Button>
                }
                secondary={
                  <Button type="button" onClick={closeCreate}>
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
