"use client";
import {
  EyeInvisibleOutlined,
  EyeOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { Amount, Card, Grid, IconButton, Skeleton, Stat, useLink } from "../ui";
import {
  amountScale,
  missingRatesText,
  Overview,
  WalletSettings,
} from "../../lib/wallet";
import { formatDate } from "../../lib/dates";
import s from "./wallet.module.css";

/** Last day of a period whose `to` is exclusive, e.g. "31 Oct". */
const projectedBy = (to: string) => {
  const end = new Date(new Date(to).getTime() - 1);
  return formatDate(end);
};

/** A headline amount that steps down in size when the figure is very long. */
export function ScaledAmount({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  return (
    <strong
      className={[s.scaled, className].filter(Boolean).join(" ")}
      data-amount-scale={amountScale(text)}
    >
      {text}
    </strong>
  );
}

/** Total balance (base currency), income and spending for a period. */
export function WalletSummary({
  overview,
  settings,
  accountCount,
  onToggleHidden,
  showProjected = true,
  unavailable = false,
}: {
  overview?: Overview;
  settings: WalletSettings;
  accountCount: number;
  onToggleHidden: () => void;
  showProjected?: boolean;
  /** Totals failed to load: show a dash instead of a loading skeleton. */
  unavailable?: boolean;
}) {
  const Link = useLink();
  const currency = overview?.currency || "NPR";
  const hidden = settings.hide_balance;
  const missing = overview?.missing_rates ?? [];
  const placeholder = unavailable ? (
    <span aria-label="Unavailable">—</span>
  ) : (
    <Skeleton width={140} height={28} />
  );
  return (
    <Grid min="200px" gap={3}>
      <Card as="section" aria-label="Wallet summary">
        <Stat
          label={
            <span className={s.statHead}>
              <span>
                Total balance · {accountCount}{" "}
                {accountCount === 1 ? "account" : "accounts"}
              </span>
              <IconButton
                size="sm"
                label={hidden ? "Show balance" : "Hide balance"}
                icon={hidden ? <EyeInvisibleOutlined /> : <EyeOutlined />}
                aria-pressed={hidden}
                onClick={onToggleHidden}
              />
            </span>
          }
          value={
            overview ? (
              <Amount
                minor={overview.balance}
                currency={currency}
                tone={!hidden && overview.balance < 0 ? "out" : "neutral"}
                sign="auto"
                size="title"
                hidden={hidden}
              />
            ) : (
              placeholder
            )
          }
          hint={
            <>
              {showProjected &&
                overview?.projected_balance != null &&
                overview.projected_balance !== overview.balance && (
                  <span>
                    Projected{" "}
                    <Amount
                      minor={overview.projected_balance}
                      currency={currency}
                      sign="auto"
                      hidden={hidden}
                    />{" "}
                    by {projectedBy(overview.to)} · after planned payments
                  </span>
                )}
              {missing.length > 0 && (
                <span className={s.missing}>
                  <WarningOutlined aria-hidden="true" /> Some amounts are left
                  out: no rate for {missingRatesText(missing)}.{" "}
                  <Link href="/settings#rates">Add a rate</Link>
                </span>
              )}
            </>
          }
        />
      </Card>
      <Card as="section" aria-label="Income this period">
        <Stat
          label="Income"
          value={
            overview ? (
              <Amount
                minor={overview.income}
                currency={currency}
                tone="in"
                sign="always"
                size="title"
                hidden={settings.hide_income}
              />
            ) : (
              placeholder
            )
          }
        />
      </Card>
      <Card as="section" aria-label="Spent this period">
        <Stat
          label="Spent · incl. group shares"
          value={
            overview ? (
              <Amount
                minor={-Math.abs(overview.expense)}
                currency={currency}
                tone="out"
                sign="always"
                size="title"
              />
            ) : (
              placeholder
            )
          }
        />
      </Card>
    </Grid>
  );
}
