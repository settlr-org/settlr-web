"use client";
import { type ButtonHTMLAttributes, type ReactNode } from "react";
import s from "./Button.module.css";
import { useLink } from "./Link";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

/** Class names for a button look on any element (links, labels). */
export function buttonClass({
  variant = "secondary",
  size = "md",
  full = false,
  icon = false,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  full?: boolean;
  icon?: boolean;
} = {}): string {
  return [
    s.button,
    s[variant],
    size !== "md" ? s[size] : "",
    full ? s.full : "",
    icon ? s.icon : "",
  ]
    .filter(Boolean)
    .join(" ");
}

type Common = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  full?: boolean;
  /** Leading glyph. */
  icon?: ReactNode;
  /** Shows a spinner and blocks clicks while work runs. */
  loading?: boolean;
  children?: ReactNode;
};

export type ButtonProps = Common &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & { href?: never };
export type LinkButtonProps = Common & {
  href: string;
  className?: string;
  "aria-label"?: string;
  title?: string;
  onClick?: () => void;
};

export function Button(props: ButtonProps | LinkButtonProps) {
  const Link = useLink();
  const {
    variant = "secondary",
    size = "md",
    full = false,
    icon,
    loading = false,
    children,
    className,
    ...rest
  } = props;
  const cls = [buttonClass({ variant, size, full }), className]
    .filter(Boolean)
    .join(" ");
  const body = (
    <>
      {loading ? <span className={s.spinner} aria-hidden /> : icon}
      {children}
    </>
  );
  if ("href" in rest && typeof rest.href === "string") {
    const { href, ...link } = rest as LinkButtonProps;
    return (
      <Link href={href} className={cls} {...link}>
        {body}
      </Link>
    );
  }
  const button = rest as ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button
      type="button"
      {...button}
      className={cls}
      disabled={button.disabled || loading}
      aria-busy={loading || undefined}
    >
      {body}
    </button>
  );
}

/** A square button holding one glyph; `label` is what assistive tech reads. */
export function IconButton({
  label,
  icon,
  variant = "ghost",
  size = "md",
  className,
  ...rest
}: {
  label: string;
  icon: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} & (
  | Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">
  | { href: string; onClick?: () => void }
)) {
  const Link = useLink();
  const cls = [buttonClass({ variant, size, icon: true }), className]
    .filter(Boolean)
    .join(" ");
  if ("href" in rest) {
    return (
      <Link href={rest.href} className={cls} aria-label={label} title={label}>
        {icon}
      </Link>
    );
  }
  return (
    <button
      type="button"
      {...(rest as ButtonHTMLAttributes<HTMLButtonElement>)}
      className={cls}
      aria-label={label}
      title={label}
    >
      {icon}
    </button>
  );
}
