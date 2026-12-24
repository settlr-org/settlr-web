"use client";
import { LockOutlined, SwapOutlined } from "@ant-design/icons";
import { Amount, Badge, List, ListRow, formatAmount } from "../ui";
import {
  Account,
  colourCss,
  entryDirection,
  LedgerEntry,
  WalletCategory,
} from "../../lib/wallet";
import { formatDate, formatDateTime } from "../../lib/dates";
import { ItemTile } from "./icons";
import s from "./wallet.module.css";

const shortDate = (iso: string | null) => (iso ? formatDate(iso) : "Planned");
const fullDate = (iso: string | null) =>
  iso ? formatDateTime(iso) : "Planned";

type Shown = {
  minor: number;
  currency: string;
  dir: "in" | "out" | "neutral";
  sign: "none" | "always";
  /** Cross-currency transfers: what the other account received. */
  received?: string;
};

function amountFor(entry: LedgerEntry, accountId?: string): Shown {
  // From one account's point of view show its signed effect in its currency.
  if (accountId) {
    if (entry.to_account_id === accountId && entry.to_account_amount != null)
      return {
        minor: entry.to_account_amount,
        currency: entry.to_currency || entry.currency,
        dir: "in",
        sign: "always",
      };
    if (entry.account_id === accountId && entry.account_amount != null)
      return {
        minor: entry.account_amount,
        currency: entry.currency,
        dir: entry.account_amount < 0 ? "out" : "in",
        sign: "always",
      };
  }
  const dir = entryDirection(entry);
  if (entry.type === "TRANSFER")
    return {
      minor: entry.amount,
      currency: entry.currency,
      dir,
      sign: "none",
      received:
        entry.to_currency &&
        entry.to_currency !== entry.currency &&
        entry.to_amount
          ? `→ ${formatAmount(entry.to_amount, entry.to_currency)}`
          : undefined,
    };
  return {
    minor: dir === "out" ? -Math.abs(entry.amount) : Math.abs(entry.amount),
    currency: entry.currency,
    dir,
    sign: dir === "neutral" ? "none" : "always",
  };
}

/** The ledger as one list of rows: date and account in the meta, amount trailing. */
export function LedgerTable({
  entries,
  accounts,
  categories,
  accountId,
  onOpen,
  caption = "Transactions",
}: {
  entries: LedgerEntry[];
  accounts: Record<string, Account>;
  categories: Record<string, WalletCategory>;
  /** When set, amounts show this account's own signed effect. */
  accountId?: string;
  onOpen?: (entry: LedgerEntry) => void;
  caption?: string;
}) {
  return (
    <List aria-label={caption}>
      {entries.map((entry) => {
        const category = entry.category_id
          ? categories[entry.category_id]
          : undefined;
        const from = entry.account_id
          ? accounts[entry.account_id]?.name || "Deleted account"
          : undefined;
        const to = entry.to_account_id
          ? accounts[entry.to_account_id]?.name || "Deleted account"
          : undefined;
        const accountText =
          entry.type === "TRANSFER"
            ? `${from ?? "—"} → ${to ?? "—"}`
            : (from ??
              (entry.kind === "GROUP_EXPENSE" ? "Not from an account" : "—"));
        const label =
          entry.title ||
          category?.name ||
          (entry.type === "SETTLEMENT"
            ? "Payment"
            : entry.type.charAt(0) + entry.type.slice(1).toLowerCase());
        const amount = amountFor(entry, accountId);
        const categoryText =
          entry.type === "TRANSFER"
            ? "Transfer"
            : entry.type === "SETTLEMENT"
              ? "Payment"
              : (category?.name ??
                (entry.source === "LOAN" ? "Loan" : "Uncategorized"));
        const groupHref = entry.loan_id
          ? `/wallet/loans/${entry.loan_id}`
          : entry.kind === "GROUP_EXPENSE" && entry.expense_id
            ? `/expenses/${entry.expense_id}`
            : entry.group_id
              ? `/groups/${entry.group_id}`
              : undefined;
        const href = entry.read_only ? groupHref : undefined;
        const open =
          !entry.read_only && onOpen ? () => onOpen(entry) : undefined;
        const leading =
          entry.type === "TRANSFER" ? (
            <ItemTile icon="wallet" color={null} />
          ) : (
            <ItemTile icon={category?.icon} color={category?.color} />
          );
        return (
          <li key={`${entry.kind}-${entry.id}`}>
            <ListRow
              href={href}
              onClick={open}
              chevron={false}
              leading={leading}
              title={label}
              meta={
                <span className={s.ledgerMeta}>
                  <time
                    dateTime={entry.occurred_at ?? undefined}
                    title={fullDate(entry.occurred_at)}
                  >
                    {shortDate(entry.occurred_at)}
                  </time>
                  <span>·</span>
                  <span>{accountText}</span>
                  <span>·</span>
                  <span>
                    {category && (
                      <i
                        className={s.dot}
                        style={{
                          ["--dot" as string]: colourCss(category.color),
                        }}
                        aria-hidden="true"
                      />
                    )}{" "}
                    {categoryText}
                  </span>
                  {entry.group_name && (
                    <Badge tone="brand">
                      <LockOutlined aria-hidden="true" /> {entry.group_name}
                    </Badge>
                  )}
                  {entry.source === "ADJUSTMENT" && <Badge>Adjustment</Badge>}
                  {entry.source === "LOAN" && (
                    <Badge>
                      <LockOutlined aria-hidden="true" /> Loan
                    </Badge>
                  )}
                  {(entry.tags ?? []).map((tag) => (
                    <span
                      key={tag.id}
                      className={s.tagBadge}
                      style={{ ["--chip" as string]: colourCss(tag.color) }}
                    >
                      #{tag.name}
                    </span>
                  ))}
                </span>
              }
              trailing={
                <>
                  <Amount
                    minor={amount.minor}
                    currency={amount.currency}
                    tone={amount.dir}
                    sign={amount.sign}
                  />
                  {amount.received && (
                    <span className={s.share}>
                      <SwapOutlined aria-hidden="true" /> {amount.received}
                    </span>
                  )}
                  {entry.kind === "GROUP_EXPENSE" &&
                    entry.total_amount != null && (
                      <span className={s.share}>
                        {accountId && entry.account_id === accountId
                          ? `paid in full · your share ${formatAmount(entry.amount, entry.currency)}`
                          : `your share of ${formatAmount(entry.total_amount, entry.currency)}`}
                      </span>
                    )}
                </>
              }
            />
          </li>
        );
      })}
    </List>
  );
}
