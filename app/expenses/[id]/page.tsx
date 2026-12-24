"use client";
import {
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  EllipsisOutlined,
  FileAddOutlined,
  FileOutlined,
  MessageOutlined,
  PaperClipOutlined,
} from "@ant-design/icons";
import { useParams, useRouter } from "next/navigation";
import {
  type ChangeEvent,
  type FormEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSession } from "../../../components/SessionProvider";
import { PageTitle } from "../../../components/shell/AppShell";
import {
  Amount,
  AmountInput,
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  FieldRow,
  FormActions,
  Grid,
  IconButton,
  InlineError,
  Input,
  List,
  ListRow,
  Menu,
  PageHeader,
  Section,
  Select,
  Sheet,
  Skeleton,
  SkeletonRows,
  Stack,
  Textarea,
  useConfirm,
  useToast,
} from "../../../components/ui";
import { usePageData } from "../../../components/usePageData";
import { useAccounts } from "../../../components/wallet/AccountSelect";
import { apiDownload, apiFetch } from "../../../lib/api";
import { formatDate, formatDateTime } from "../../../lib/dates";
import { plural } from "../../../lib/format";
import { asSplitMode, buildSplits, toMinor } from "../../../lib/splits";
import {
  type Attachment,
  type Category,
  type Comment,
  type Expense,
  type Group,
  type Member,
  type Split,
  labelize,
} from "../../../lib/types";
import type { Account } from "../../../lib/wallet";
import s from "./page.module.css";

/** One participant's part of the expense in minor units, from the split rule. */
function splitAmount(expense: Expense, split: Split): number {
  const splits = expense.splits ?? [];
  switch (asSplitMode(expense.split_mode)) {
    case "EXACT":
      return split.amount ?? 0;
    case "PERCENTAGE":
      return Math.round((expense.amount * (split.percentage ?? 0)) / 100);
    case "SHARES": {
      const total = splits.reduce((n, x) => n + (x.shares ?? 0), 0);
      return total
        ? Math.round((expense.amount * (split.shares ?? 0)) / total)
        : 0;
    }
    default:
      return splits.length ? Math.round(expense.amount / splits.length) : 0;
  }
}
const splitDetail = (expense: Expense, split: Split) => {
  switch (asSplitMode(expense.split_mode)) {
    case "PERCENTAGE":
      return `${split.percentage ?? 0}%`;
    case "SHARES":
      return plural(split.shares ?? 0, "share");
    case "EXACT":
      return "Exact amount";
    default:
      return "Equal share";
  }
};

export default function ExpenseDetail() {
  const confirm = useConfirm();
  const toast = useToast();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useSession();
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [commenting, setCommenting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const { data, loading, failure, reload } = usePageData(
    async () => {
      const e = await apiFetch<Expense>(`/api/v1/expenses/${id}`);
      const [g, m, c, cm, a] = await Promise.all([
        apiFetch<Group>(`/api/v1/groups/${e.group_id}`),
        apiFetch<{ data: Member[] }>(`/api/v1/groups/${e.group_id}/members`),
        apiFetch<{ data: Category[] }>("/api/v1/categories"),
        apiFetch<{ data: Comment[] }>(`/api/v1/expenses/${id}/comments`),
        apiFetch<{ data: Attachment[] }>(`/api/v1/expenses/${id}/attachments`),
      ]);
      return {
        expense: e,
        group: g,
        members: m.data,
        categories: c.data,
        comments: cm.data,
        attachments: a.data,
      };
    },
    [id],
    "Could not load expense.",
  );
  const expense = data?.expense;
  const group = data?.group;
  const members = useMemo(() => data?.members ?? [], [data]);
  const categories = data?.categories ?? [];
  const comments = data?.comments ?? [];
  const attachments = data?.attachments ?? [];
  const names = useMemo(
    () => Object.fromEntries(members.map((m) => [m.id, m.name])),
    [members],
  );
  const category = categories.find((c) => c.id === expense?.category_id);
  const payer = expense ? names[expense.paid_by] || "Group member" : "";

  const addComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form).get("body");
    setCommenting(true);
    setError("");
    try {
      await apiFetch(`/api/v1/expenses/${id}/comments`, {
        method: "POST",
        body: JSON.stringify({ body }),
      });
      form.reset();
      await reload();
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not add comment.");
    } finally {
      setCommenting(false);
    }
  };
  const removeComment = async (comment: Comment) => {
    if (
      !(await confirm({
        title: "Delete comment?",
        description: "This comment will be permanently removed.",
        confirmLabel: "Delete comment",
        danger: true,
      }))
    )
      return;
    setError("");
    try {
      await apiFetch(`/api/v1/comments/${comment.id}`, { method: "DELETE" });
      await reload();
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not delete comment.");
    }
  };
  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const body = new FormData();
    body.append("file", file);
    setUploading(true);
    setError("");
    try {
      await apiFetch(`/api/v1/expenses/${id}/attachments`, {
        method: "POST",
        body,
      });
      toast({ message: `${file.name} attached.` });
      await reload();
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not upload attachment.");
    } finally {
      setUploading(false);
    }
    event.target.value = "";
  };
  const removeAttachment = async (file: Attachment) => {
    if (
      !(await confirm({
        title: "Delete attachment?",
        description: `“${file.file_name}” will be permanently removed.`,
        confirmLabel: "Delete attachment",
        danger: true,
      }))
    )
      return;
    setError("");
    try {
      await apiFetch(`/api/v1/attachments/${file.id}`, { method: "DELETE" });
      await reload();
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not delete attachment.");
    }
  };
  const remove = async () => {
    if (
      !expense ||
      !(await confirm({
        title: "Delete expense?",
        description: `“${expense.description}” will be permanently removed.`,
        confirmLabel: "Delete expense",
        danger: true,
      }))
    )
      return;
    setError("");
    try {
      await apiFetch(`/api/v1/expenses/${id}`, { method: "DELETE" });
      toast({ message: "Expense deleted." });
      router.replace(`/groups/${expense.group_id}`);
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not delete expense.");
    }
  };

  return (
    <>
      <PageTitle title={expense?.description || "Expense"} />
      <PageHeader
        back={
          group
            ? { href: `/groups/${group.id}`, label: group.name }
            : { href: "/groups", label: "Groups" }
        }
        title={expense?.description || "Expense"}
        description={
          expense && group
            ? `${formatDate(expense.expense_date)} · ${group.name}`
            : "Loading expense details…"
        }
        actions={
          expense && (
            <>
              <Button
                variant="primary"
                icon={<EditOutlined />}
                onClick={() => setEditing(true)}
                data-testid="expense-edit"
              >
                Edit
              </Button>
              <Menu
                label="More actions"
                items={[
                  {
                    label: "Delete expense",
                    icon: <DeleteOutlined />,
                    danger: true,
                    onSelect: () => void remove(),
                  },
                ]}
                trigger={({ open: _open, ...props }) => (
                  <IconButton
                    label="More"
                    icon={<EllipsisOutlined />}
                    {...props}
                  />
                )}
              />
            </>
          )
        }
      />

      {loading ? (
        <Stack gap={5}>
          <Card hero>
            <Stack gap={3}>
              <Skeleton width="45%" height={36} />
              <Skeleton width="60%" height={16} />
            </Stack>
          </Card>
          <Card flush>
            <SkeletonRows count={3} />
          </Card>
        </Stack>
      ) : failure ? (
        <Card>
          <ErrorState
            message={failure.message}
            retry={failure.kind === "retry" ? reload : undefined}
            back={
              failure.kind === "missing"
                ? { href: "/groups", label: "All groups" }
                : undefined
            }
          />
        </Card>
      ) : (
        expense &&
        group && (
          <Stack gap={6}>
            {error && (
              <InlineError message={error} onDismiss={() => setError("")} />
            )}

            <Card hero>
              <Stack gap={3}>
                <Amount
                  minor={expense.amount}
                  currency={expense.currency}
                  size="display"
                />
                <p className={s.sentence}>
                  <Avatar name={payer} size={28} />
                  <span>
                    {expense.paid_by === user?.id ? "You" : payer} paid on{" "}
                    {formatDate(expense.expense_date)}
                  </span>
                </p>
                <Stack direction="row" gap={2} wrap>
                  <Badge tone="brand">
                    {labelize(asSplitMode(expense.split_mode))} split
                  </Badge>
                  <Badge>{category ? category.name : "Uncategorized"}</Badge>
                  {expense.payer_account_id && (
                    <Badge tone="positive">Tracked in Wallet</Badge>
                  )}
                </Stack>
                {expense.notes && <p className={s.notes}>{expense.notes}</p>}
              </Stack>
            </Card>

            <Section
              title="Split"
              meta={plural(expense.splits?.length ?? 0, "participant")}
            >
              <Card flush>
                {expense.splits?.length ? (
                  <List aria-label="Split">
                    {expense.splits.map((split) => {
                      const name = names[split.user_id] || "Member";
                      const self = split.user_id === user?.id;
                      return (
                        <li key={split.user_id}>
                          <ListRow
                            leading={<Avatar name={name} />}
                            title={self ? `${name} (you)` : name}
                            meta={splitDetail(expense, split)}
                            trailing={
                              <Amount
                                minor={splitAmount(expense, split)}
                                currency={expense.currency}
                                tone={self ? "out" : "neutral"}
                              />
                            }
                          />
                        </li>
                      );
                    })}
                  </List>
                ) : (
                  <EmptyState
                    title="No participants"
                    text="This expense is not split with anyone."
                  />
                )}
              </Card>
            </Section>

            <Section title="Comments" meta={plural(comments.length, "comment")}>
              <Stack gap={4}>
                <Card flush>
                  {comments.length ? (
                    <List aria-label="Comments">
                      {comments.map((comment) => (
                        <li key={comment.id}>
                          <ListRow
                            leading={<Avatar name={comment.name} />}
                            title={
                              <span className={s.commentBody}>
                                {comment.body}
                              </span>
                            }
                            meta={`${comment.name} · ${formatDateTime(comment.created_at)}`}
                            trailing={
                              comment.user_id === user?.id ? (
                                <IconButton
                                  label="Delete comment"
                                  icon={<DeleteOutlined />}
                                  size="sm"
                                  onClick={() => void removeComment(comment)}
                                />
                              ) : undefined
                            }
                          />
                        </li>
                      ))}
                    </List>
                  ) : (
                    <EmptyState
                      icon={<MessageOutlined />}
                      title="No comments yet"
                      text="Comments keep decisions attached to the expense."
                    />
                  )}
                </Card>
                <Card>
                  <form onSubmit={addComment}>
                    <Field label="Add a comment">
                      {(a) => (
                        <span className={s.composer}>
                          <Input
                            {...a}
                            name="body"
                            required
                            maxLength={2000}
                            placeholder="Add context or ask a question"
                            data-testid="comment-body"
                          />
                          <Button
                            type="submit"
                            variant="primary"
                            loading={commenting}
                            data-testid="comment-submit"
                          >
                            Comment
                          </Button>
                        </span>
                      )}
                    </Field>
                  </form>
                </Card>
              </Stack>
            </Section>

            <Section
              title="Receipts and files"
              meta="JPG, PNG, WebP, or PDF up to 5 MB"
              action={
                <>
                  <input
                    ref={fileInput}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={upload}
                    className={s.fileInput}
                    aria-label="Choose a file to attach"
                    tabIndex={-1}
                    data-testid="attachment-file"
                  />
                  <Button
                    size="sm"
                    icon={<FileAddOutlined />}
                    loading={uploading}
                    onClick={() => fileInput.current?.click()}
                  >
                    Add file
                  </Button>
                </>
              }
            >
              <Card flush>
                {attachments.length ? (
                  <List aria-label="Attachments">
                    {attachments.map((file) => (
                      <li key={file.id}>
                        <ListRow
                          leading={
                            <span className={s.glyph} aria-hidden>
                              <FileOutlined />
                            </span>
                          }
                          title={file.file_name}
                          meta={`${Math.ceil(file.size_bytes / 1024)} KB · ${file.mime_type}`}
                          trailing={
                            <span className={s.rowActions}>
                              <IconButton
                                label={`Download ${file.file_name}`}
                                icon={<DownloadOutlined />}
                                size="sm"
                                onClick={() =>
                                  void apiDownload(
                                    file.file_url,
                                    file.file_name,
                                  )
                                }
                              />
                              {file.user_id === user?.id && (
                                <IconButton
                                  label={`Delete ${file.file_name}`}
                                  icon={<DeleteOutlined />}
                                  size="sm"
                                  onClick={() => void removeAttachment(file)}
                                />
                              )}
                            </span>
                          }
                        />
                      </li>
                    ))}
                  </List>
                ) : (
                  <EmptyState
                    icon={<PaperClipOutlined />}
                    title="No files yet"
                    text="Attach a receipt or document to this expense."
                    action={
                      <Button
                        icon={<FileAddOutlined />}
                        onClick={() => fileInput.current?.click()}
                      >
                        Add file
                      </Button>
                    }
                  />
                )}
              </Card>
            </Section>
          </Stack>
        )
      )}

      {editing && expense && user && (
        <EditExpenseSheet
          expense={expense}
          members={members}
          categories={categories}
          userId={user.id}
          onClose={() => setEditing(false)}
          onDone={() => {
            setEditing(false);
            toast({ message: "Expense changes saved." });
            void reload();
          }}
        />
      )}
    </>
  );
}

/** "Paid from": links the expense to one of the payer's wallet accounts. */
function AccountField({
  value,
  onChange,
  accounts,
  currency,
}: {
  value: string;
  onChange: (id: string) => void;
  accounts: Account[];
  currency: string;
}) {
  const options = accounts.filter((a) => !a.archived || a.id === value);
  return (
    <Field label="Paid from" optional>
      {(a) => (
        <Select
          {...a}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">Not tracked in Wallet</option>
          {options.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name} · {account.currency}
              {account.currency !== currency ? " (converted)" : ""}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

function EditExpenseSheet({
  expense,
  members,
  categories,
  userId,
  onClose,
  onDone,
}: {
  expense: Expense;
  members: Member[];
  categories: Category[];
  userId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const accounts = useAccounts();
  const [paidBy, setPaidBy] = useState(expense.paid_by);
  const [payerAccount, setPayerAccount] = useState(
    expense.payer_account_id || "",
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const names = Object.fromEntries(members.map((m) => [m.id, m.name]));
  const mode = asSplitMode(expense.split_mode);
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const amount = toMinor(data.get("amount") as string | null);
    const ids = (expense.splits || []).map((split) => split.user_id);
    const built = ids.length
      ? buildSplits(
          mode,
          ids,
          Object.fromEntries(
            ids.map((uid) => [uid, String(data.get(`split-${uid}`) ?? "")]),
          ),
          amount,
        )
      : { ok: true as const, splits: [] };
    if (!built.ok) {
      setError(built.error);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await apiFetch(`/api/v1/expenses/${expense.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          description: data.get("description"),
          amount,
          currency: expense.currency,
          paid_by: data.get("paid_by"),
          expense_date: data.get("expense_date"),
          // "" clears; the API keeps a category when the field is omitted/null.
          category_id: data.get("category_id") || "",
          notes: data.get("notes"),
          split_mode: expense.split_mode,
          splits: built.splits,
          // Only the payer may link their own account; null unlinks it.
          ...(paidBy === userId
            ? { payer_account_id: payerAccount || null }
            : {}),
        }),
      });
      onDone();
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not save expense.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      wide
      title="Edit expense"
      description={`Amounts stay in ${expense.currency}; the ${labelize(mode).toLowerCase()} split keeps its participants.`}
      onClose={onClose}
    >
      <form onSubmit={save}>
        <Stack gap={4}>
          <Field label="Description">
            {(a) => (
              <Input
                {...a}
                name="description"
                defaultValue={expense.description}
                required
                data-autofocus
              />
            )}
          </Field>
          <FieldRow>
            <Field label="Amount">
              {(a) => (
                <AmountInput
                  {...a}
                  name="amount"
                  currency={expense.currency}
                  min="0.01"
                  defaultValue={expense.amount / 100}
                  required
                />
              )}
            </Field>
            <Field label="Date">
              {(a) => (
                <Input
                  {...a}
                  name="expense_date"
                  type="date"
                  defaultValue={expense.expense_date}
                />
              )}
            </Field>
          </FieldRow>
          <FieldRow>
            <Field label="Paid by">
              {(a) => (
                <Select
                  {...a}
                  name="paid_by"
                  defaultValue={expense.paid_by}
                  onChange={(e) => setPaidBy(e.target.value)}
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Category">
              {(a) => (
                <Select
                  {...a}
                  name="category_id"
                  defaultValue={expense.category_id || ""}
                >
                  <option value="">Uncategorized</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </FieldRow>
          {paidBy === userId && accounts.length > 0 && (
            <AccountField
              value={payerAccount}
              onChange={setPayerAccount}
              accounts={accounts}
              currency={expense.currency}
            />
          )}
          {mode !== "EQUAL" && (expense.splits?.length ?? 0) > 0 && (
            <fieldset className={s.fieldset}>
              <legend className={s.legend}>{labelize(mode)} values</legend>
              <Grid min="150px" gap={3}>
                {expense.splits?.map((split) => (
                  <Field
                    key={split.user_id}
                    label={names[split.user_id] || "Member"}
                  >
                    {(a) => (
                      <Input
                        {...a}
                        name={`split-${split.user_id}`}
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step={mode === "EXACT" ? "0.01" : "1"}
                        placeholder={
                          mode === "EXACT"
                            ? expense.currency
                            : mode === "PERCENTAGE"
                              ? "%"
                              : "shares"
                        }
                        defaultValue={
                          mode === "EXACT"
                            ? (split.amount || 0) / 100
                            : mode === "PERCENTAGE"
                              ? split.percentage
                              : split.shares
                        }
                      />
                    )}
                  </Field>
                ))}
              </Grid>
            </fieldset>
          )}
          <Field label="Notes" optional>
            {(a) => (
              <Textarea {...a} name="notes" defaultValue={expense.notes} />
            )}
          </Field>
          <FormActions
            error={error}
            primary={
              <Button
                variant="primary"
                type="submit"
                loading={busy}
                data-testid="expense-save"
              >
                Save changes
              </Button>
            }
            secondary={
              <Button type="button" onClick={onClose}>
                Cancel
              </Button>
            }
          />
        </Stack>
      </form>
    </Sheet>
  );
}
