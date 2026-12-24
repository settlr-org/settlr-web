"use client";
import { type CSSProperties, type ReactNode } from "react";
import s from "./Data.module.css";
import { useLink } from "./Link";
import { Button } from "./Button";

const cx = (...names: Array<string | false | undefined>) =>
  names.filter(Boolean).join(" ");

export type Tone = "in" | "out" | "neutral" | "warn";

/** Money in minor units as "NPR 1,240.00", tabular, with the currency code. */
export function formatAmount(
  minor: number,
  currency: string,
  { sign = "none" }: { sign?: "none" | "auto" | "always" } = {},
): string {
  let body: string;
  try {
    body = new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      currencyDisplay: "code",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Math.abs(minor) / 100);
  } catch {
    body = `${currency} ${(Math.abs(minor) / 100).toFixed(2)}`;
  }
  const prefix =
    sign === "none"
      ? ""
      : minor < 0
        ? "− "
        : sign === "always" && minor > 0
          ? "+ "
          : "";
  return prefix + body;
}

export function Amount({
  minor,
  currency,
  tone = "neutral",
  sign = "none",
  size = "body",
  hidden = false,
  className,
  title,
}: {
  minor: number;
  currency: string;
  /** "auto" colours by sign; others force a colour. */
  tone?: Tone | "auto";
  sign?: "none" | "auto" | "always";
  size?: "body" | "title" | "display";
  /** Privacy mode: the digits are masked. */
  hidden?: boolean;
  className?: string;
  title?: string;
}) {
  const resolved: Tone =
    tone === "auto" ? (minor > 0 ? "in" : minor < 0 ? "out" : "neutral") : tone;
  return (
    <span
      className={cx(
        s.amount,
        size === "title" && s.amountTitle,
        size === "display" && s.amountDisplay,
        resolved !== "neutral" && s[resolved],
        className,
      )}
      title={title}
    >
      {hidden ? `${currency} ••••` : formatAmount(minor, currency, { sign })}
    </span>
  );
}

export function Stat({
  label,
  value,
  hint,
  icon,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx(s.stat, className)}>
      <span className={s.statLabel}>
        {icon}
        {label}
      </span>
      <span className={s.statValue}>{value}</span>
      {hint && <span className={s.statHint}>{hint}</span>}
    </div>
  );
}

export function Avatar({
  name,
  src,
  size = 36,
  tone = "cool",
  className,
}: {
  name: string;
  src?: string | null;
  size?: number;
  tone?: "cool" | "warm" | "brand";
  className?: string;
}) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("");
  return (
    <span
      className={cx(
        s.avatar,
        size < 32 && s.avatarSm,
        size >= 48 && s.avatarLg,
        tone === "warm" && s.avatarWarm,
        tone === "brand" && s.avatarBrand,
        className,
      )}
      style={{ width: size, height: size }}
      aria-hidden={src ? undefined : true}
    >
      {src ? <img src={src} alt={name} /> : initials}
    </span>
  );
}

/** A 40px tile holding one icon: the leading slot of a row without an avatar. */
export function IconTile({
  icon,
  tone = "brand",
  className,
}: {
  icon: ReactNode;
  tone?: "brand" | "muted" | "positive" | "negative" | "warning";
  className?: string;
}) {
  return (
    <span
      className={cx(
        s.tile,
        tone === "muted" && s.tileMuted,
        tone === "positive" && s.tilePositive,
        tone === "negative" && s.tileNegative,
        tone === "warning" && s.tileWarning,
        className,
      )}
      aria-hidden
    >
      {icon}
    </span>
  );
}

export function Badge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: "neutral" | "positive" | "negative" | "warning" | "brand";
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cx(
        s.badge,
        tone === "positive" && s.badgePositive,
        tone === "negative" && s.badgeNegative,
        tone === "warning" && s.badgeWarning,
        tone === "brand" && s.badgeBrand,
        className,
      )}
    >
      {children}
    </span>
  );
}

/** The one row shape: leading glyph, title, meta, trailing value. */
export function ListRow({
  leading,
  title,
  meta,
  trailing,
  href,
  onClick,
  chevron,
  selected = false,
  className,
  style,
  ...rest
}: {
  leading?: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  trailing?: ReactNode;
  href?: string;
  onClick?: () => void;
  /** Defaults to on for links. */
  chevron?: boolean;
  selected?: boolean;
  className?: string;
  style?: CSSProperties;
  "aria-label"?: string;
  "data-testid"?: string;
}) {
  const Link = useLink();
  const body = (
    <>
      {leading}
      <span className={s.rowBody}>
        <span className={s.rowTitle}>{title}</span>
        {meta && <span className={s.rowMeta}>{meta}</span>}
      </span>
      {trailing && <span className={s.rowTrailing}>{trailing}</span>}
      {(chevron ?? Boolean(href)) && (
        <span className={s.rowChevron} aria-hidden>
          ›
        </span>
      )}
    </>
  );
  const cls = cx(
    s.row,
    (href || onClick) && s.rowLink,
    selected && s.rowSelected,
    className,
  );
  if (href)
    return (
      <Link href={href} className={cls} style={style} {...rest}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button
        type="button"
        className={cls}
        style={style}
        onClick={onClick}
        {...rest}
      >
        {body}
      </button>
    );
  return (
    <div className={cls} style={style} {...rest}>
      {body}
    </div>
  );
}

/** Rows separated by hairlines; put ListRows inside <li>s. */
export function List({
  children,
  className,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <ul className={cx(s.list, className)} {...rest}>
      {children}
    </ul>
  );
}

export function Progress({
  value,
  max = 100,
  label,
  className,
}: {
  value: number;
  max?: number;
  /** What the bar measures, for assistive tech. */
  label: string;
  className?: string;
}) {
  const ratio = max > 0 ? value / max : 0;
  return (
    <span
      className={cx(
        s.progress,
        ratio >= 1 && s.progressOver,
        ratio >= 0.8 && ratio < 1 && s.progressWarn,
        className,
      )}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(value, max)}
    >
      <span
        className={s.progressBar}
        style={{ width: `${Math.min(100, Math.max(0, ratio * 100))}%` }}
      />
    </span>
  );
}

export function Skeleton({
  width = "100%",
  height = 16,
  circle = false,
  className,
}: {
  width?: number | string;
  height?: number | string;
  circle?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cx(s.skeleton, circle && s.skeletonCircle, className)}
      style={{ width, height }}
      aria-hidden
    />
  );
}

/** Placeholder rows in the shape of a list while it loads. */
export function SkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={s.row}>
          <Skeleton width={36} height={36} circle />
          <span className={s.rowBody}>
            <Skeleton width="55%" height={14} />
            <Skeleton width="35%" height={12} className={s.skeletonGap} />
          </span>
          <Skeleton width={72} height={16} />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  action,
  className,
}: {
  icon?: ReactNode;
  title: ReactNode;
  text?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx(s.state, className)}>
      {icon && (
        <span className={s.stateIcon} aria-hidden>
          {icon}
        </span>
      )}
      <h3 className={s.stateTitle}>{title}</h3>
      {text && <p className={s.stateText}>{text}</p>}
      {action && <div className={s.stateActions}>{action}</div>}
    </div>
  );
}

/** Replaces a view whose data failed to load; never zeros or an empty list. */
export function ErrorState({
  title = "Something went wrong",
  message,
  retry,
  back,
  className,
}: {
  title?: ReactNode;
  message: ReactNode;
  retry?: () => void;
  /** A way back when retrying cannot help (missing, forbidden). */
  back?: { href: string; label: string };
  className?: string;
}) {
  return (
    <div className={cx(s.state, className)} role="alert">
      <span className={cx(s.stateIcon, s.stateIconError)} aria-hidden>
        !
      </span>
      <h3 className={s.stateTitle}>{title}</h3>
      <p className={s.stateText}>{message}</p>
      {(retry || back) && (
        <div className={s.stateActions}>
          {retry && (
            <Button variant="primary" onClick={retry}>
              Try again
            </Button>
          )}
          {back && <Button href={back.href}>{back.label}</Button>}
        </div>
      )}
    </div>
  );
}

/** A one-line error beside the thing that failed, for actions. */
export function InlineError({
  message,
  onDismiss,
  className,
}: {
  message: ReactNode;
  onDismiss?: () => void;
  className?: string;
}) {
  return (
    <div className={cx(s.inlineError, className)} role="alert">
      <span>{message}</span>
      {onDismiss && (
        <Button size="sm" variant="ghost" onClick={onDismiss}>
          Dismiss
        </Button>
      )}
    </div>
  );
}
