"use client";
import { FormEvent, useState } from "react";
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  TagsOutlined,
} from "@ant-design/icons";
import { PageTitle } from "../../../components/shell/AppShell";
import {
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
  useToast,
} from "../../../components/ui";
import {
  errorText,
  useWalletRefs,
  walletWrite,
} from "../../../components/wallet/data";
import { ItemTile } from "../../../components/wallet/icons";
import { StyleModal } from "../../../components/wallet/StyleModal";
import { suggestColour, Tag } from "../../../lib/wallet";
import { plural } from "../../../lib/format";

export default function TagsPage() {
  const confirm = useConfirm();
  const toast = useToast();
  const { refs, error, setError, reload } = useWalletRefs();
  const [editing, setEditing] = useState<Tag>();
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [busy, setBusy] = useState(false);
  const tags = refs?.tags ?? [];

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const name = String(new FormData(form).get("name") || "").trim();
    if (!name) return;
    setBusy(true);
    setCreateError("");
    try {
      await walletWrite("/api/v1/tags", "POST", {
        name,
        color: suggestColour(tags.length),
        icon: "tag",
      });
      form.reset();
      setCreating(false);
      toast({ message: `Tag “${name}” created.` });
      await reload();
    } catch (cause) {
      setCreateError(errorText(cause, "Could not create the tag."));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (tag: Tag) => {
    if (
      !(await confirm({
        title: `Delete “${tag.name}”?`,
        description: "It is removed from every transaction that uses it.",
        confirmLabel: "Delete tag",
        danger: true,
      }))
    )
      return;
    try {
      await walletWrite(`/api/v1/tags/${tag.id}`, "DELETE");
      toast({ message: `Tag “${tag.name}” deleted.` });
      await reload();
    } catch (cause) {
      setError(errorText(cause, "Could not delete the tag."));
    }
  };

  return (
    <>
      <PageTitle title="Tags" />
      <PageHeader
        back={{ href: "/wallet", label: "Wallet" }}
        title="Tags"
        description={
          refs
            ? plural(tags.length, "tag")
            : "Cross-cutting labels such as #trip or #work for any transaction."
        }
        actions={
          <Button
            variant="primary"
            icon={<PlusOutlined />}
            disabled={!refs}
            onClick={() => setCreating(true)}
          >
            New tag
          </Button>
        }
      />

      {!refs ? (
        error ? (
          <Card>
            <ErrorState message={error} retry={() => void reload()} />
          </Card>
        ) : (
          <Card flush>
            <SkeletonRows count={4} />
          </Card>
        )
      ) : (
        <Stack gap={4}>
          {error && (
            <InlineError message={error} onDismiss={() => setError("")} />
          )}
          {tags.length ? (
            <Card flush>
              <List aria-label="Your tags">
                {tags.map((t) => (
                  <li key={t.id}>
                    <ListRow
                      leading={
                        <ItemTile icon={t.icon || "tag"} color={t.color} />
                      }
                      title={`#${t.name}`}
                      trailing={
                        <Stack direction="row" gap={1}>
                          <IconButton
                            label={`Edit ${t.name}`}
                            icon={<EditOutlined />}
                            size="sm"
                            onClick={() => setEditing(t)}
                          />
                          <IconButton
                            label={`Delete ${t.name}`}
                            icon={<DeleteOutlined />}
                            size="sm"
                            onClick={() => void remove(t)}
                          />
                        </Stack>
                      }
                    />
                  </li>
                ))}
              </List>
            </Card>
          ) : (
            <Card>
              <EmptyState
                icon={<TagsOutlined />}
                title="No tags yet"
                text="Tags group transactions across accounts and categories."
                action={
                  <Button
                    variant="primary"
                    icon={<PlusOutlined />}
                    onClick={() => setCreating(true)}
                  >
                    New tag
                  </Button>
                }
              />
            </Card>
          )}
        </Stack>
      )}

      {creating && (
        <Dialog
          title="New tag"
          description="Short and lowercase works best, e.g. trip."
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
                    maxLength={50}
                    placeholder="New tag, e.g. trip"
                    aria-label="New tag name"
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
          kind="tag"
          item={editing}
          onClose={() => setEditing(undefined)}
          onSaved={async (name) => {
            setEditing(undefined);
            toast({ message: `Tag “${name}” saved.` });
            await reload();
          }}
        />
      )}
    </>
  );
}
