"use client";
import { FormEvent, useState } from "react";
import {
  AppstoreOutlined,
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  EditOutlined,
  LockOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { PageTitle } from "../../../components/shell/AppShell";
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Field,
  FormActions,
  IconButton,
  InlineError,
  Input,
  List,
  ListRow,
  PageHeader,
  SkeletonRows,
  Stack,
  useConfirm,
  useLink,
  useToast,
} from "../../../components/ui";
import {
  errorText,
  useWalletRefs,
  walletWrite,
} from "../../../components/wallet/data";
import { ItemTile } from "../../../components/wallet/icons";
import { StyleModal } from "../../../components/wallet/StyleModal";
import { moveItem, suggestColour, WalletCategory } from "../../../lib/wallet";
import s from "./page.module.css";

export default function CategoriesPage() {
  const confirm = useConfirm();
  const toast = useToast();
  const Link = useLink();
  const { refs, error, setError, reload } = useWalletRefs();
  const [editing, setEditing] = useState<WalletCategory>();
  const [order, setOrder] = useState<WalletCategory[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [busy, setBusy] = useState(false);
  const categories = refs?.categories ?? [];
  const listed = order ?? categories;
  const yours = categories.filter((c) => !c.is_system).length;
  const builtIn = categories.length - yours;

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const name = String(new FormData(form).get("name") || "").trim();
    if (!name) return;
    setBusy(true);
    setCreateError("");
    try {
      await walletWrite("/api/v1/categories", "POST", {
        name,
        icon: "tag",
        color: suggestColour(categories.length),
      });
      form.reset();
      setCreating(false);
      toast({ message: `Category “${name}” created.` });
      await reload();
    } catch (cause) {
      setCreateError(errorText(cause, "Could not create the category."));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (category: WalletCategory) => {
    if (
      !(await confirm({
        title: `Delete “${category.name}”?`,
        description:
          "Transactions and group expenses using it become uncategorized.",
        confirmLabel: "Delete category",
        danger: true,
      }))
    )
      return;
    try {
      await walletWrite(`/api/v1/categories/${category.id}`, "DELETE");
      toast({ message: `Category “${category.name}” deleted.` });
      await reload();
    } catch (cause) {
      setError(errorText(cause, "Could not delete the category."));
    }
  };

  const saveOrder = async () => {
    if (!order) return;
    setBusy(true);
    try {
      await walletWrite("/api/v1/categories/reorder", "POST", {
        ids: order.map((c) => c.id),
      });
      setOrder(null);
      toast({ message: "Category order saved." });
      await reload();
    } catch (cause) {
      setError(errorText(cause, "Could not save the order."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageTitle title="Categories" />
      <PageHeader
        back={{ href: "/wallet", label: "Wallet" }}
        title="Categories"
        description={
          refs
            ? `${yours} yours · ${builtIn} built in`
            : "Name, colour and order the categories you file money under."
        }
        actions={
          order ? undefined : (
            <>
              {categories.length > 1 && (
                <Button onClick={() => setOrder(categories)}>Reorder</Button>
              )}
              <Button
                variant="primary"
                icon={<PlusOutlined />}
                disabled={!refs}
                onClick={() => setCreating(true)}
              >
                New category
              </Button>
            </>
          )
        }
      />

      {!refs ? (
        error ? (
          <Card>
            <ErrorState message={error} retry={() => void reload()} />
          </Card>
        ) : (
          <Card flush>
            <SkeletonRows count={6} />
          </Card>
        )
      ) : (
        <Stack gap={4}>
          {error && (
            <InlineError message={error} onDismiss={() => setError("")} />
          )}
          {!categories.length ? (
            <Card>
              <EmptyState
                icon={<AppstoreOutlined />}
                title="No categories yet"
                text="Categories file your spending and income so reports and budgets have something to group by."
                action={
                  <Button
                    variant="primary"
                    icon={<PlusOutlined />}
                    onClick={() => setCreating(true)}
                  >
                    New category
                  </Button>
                }
              />
            </Card>
          ) : (
            <Card flush>
              <List aria-label="All categories">
                {listed.map((c, index) => (
                  <li key={c.id}>
                    <ListRow
                      href={
                        order || !c.is_system
                          ? undefined
                          : `/wallet/categories/${c.id}`
                      }
                      chevron={false}
                      leading={<ItemTile icon={c.icon} color={c.color} />}
                      title={
                        order || c.is_system ? (
                          c.name
                        ) : (
                          <Link
                            href={`/wallet/categories/${c.id}`}
                            className={s.titleLink}
                          >
                            {c.name}
                          </Link>
                        )
                      }
                      meta={
                        c.is_system ? (
                          <>
                            <LockOutlined aria-hidden="true" /> Built in ·{" "}
                            {c.grouping}
                          </>
                        ) : (
                          "Yours"
                        )
                      }
                      trailing={
                        order ? (
                          <Stack direction="row" gap={1}>
                            <IconButton
                              label={`Move ${c.name} up`}
                              icon={<ArrowUpOutlined />}
                              variant="secondary"
                              size="sm"
                              disabled={index === 0}
                              onClick={() =>
                                setOrder(moveItem(order, index, -1))
                              }
                            />
                            <IconButton
                              label={`Move ${c.name} down`}
                              icon={<ArrowDownOutlined />}
                              variant="secondary"
                              size="sm"
                              disabled={index === order.length - 1}
                              onClick={() =>
                                setOrder(moveItem(order, index, 1))
                              }
                            />
                          </Stack>
                        ) : c.is_system ? (
                          <Badge>Built in</Badge>
                        ) : (
                          <Stack direction="row" gap={1}>
                            <IconButton
                              label={`Edit ${c.name}`}
                              icon={<EditOutlined />}
                              size="sm"
                              onClick={() => setEditing(c)}
                            />
                            <IconButton
                              label={`Delete ${c.name}`}
                              icon={<DeleteOutlined />}
                              size="sm"
                              onClick={() => void remove(c)}
                            />
                          </Stack>
                        )
                      }
                    />
                  </li>
                ))}
              </List>
              {order && (
                <div className={s.footer}>
                  <Button onClick={() => setOrder(null)}>Cancel</Button>
                  <Button
                    variant="primary"
                    loading={busy}
                    onClick={() => void saveOrder()}
                  >
                    Save order
                  </Button>
                </div>
              )}
            </Card>
          )}
        </Stack>
      )}

      {creating && (
        <Dialog
          title="New category"
          description="Pick a colour and icon after it is created."
          onClose={() => {
            setCreating(false);
            setCreateError("");
          }}
        >
          <form onSubmit={create}>
            <Stack gap={4}>
              <Field label="Name">
                {(a) => (
                  <Input
                    {...a}
                    name="name"
                    required
                    maxLength={100}
                    placeholder="New category, e.g. Subscriptions"
                    aria-label="New category name"
                    data-autofocus
                  />
                )}
              </Field>
              <FormActions
                error={createError}
                primary={
                  <Button
                    variant="primary"
                    type="submit"
                    icon={<PlusOutlined />}
                    loading={busy}
                  >
                    Add
                  </Button>
                }
                secondary={
                  <Button type="button" onClick={() => setCreating(false)}>
                    Cancel
                  </Button>
                }
              />
            </Stack>
          </form>
        </Dialog>
      )}
      {editing && (
        <StyleModal
          kind="category"
          item={editing}
          onClose={() => setEditing(undefined)}
          onSaved={async (name) => {
            setEditing(undefined);
            toast({ message: `Category “${name}” saved.` });
            await reload();
          }}
        />
      )}
    </>
  );
}
