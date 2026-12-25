"use client";
import { type CSSProperties, type ElementType, type ReactNode } from "react";
import s from "./Layout.module.css";
import { useLink } from "./Link";

const cx = (...names: Array<string | false | undefined>) =>
  names.filter(Boolean).join(" ");

export function Card({
  children,
  tone = "surface",
  hero = false,
  flush = false,
  href,
  onClick,
  as,
  className,
  style,
  ...rest
}: {
  children: ReactNode;
  tone?: "surface" | "muted" | "band";
  /** Larger radius and padding: the headline card of a page. */
  hero?: boolean;
  /** No padding: the children (rows, a table) run edge to edge. */
  flush?: boolean;
  /** Makes the whole card one link. */
  href?: string;
  onClick?: () => void;
  as?: ElementType;
  className?: string;
  style?: CSSProperties;
  "aria-label"?: string;
  "data-testid"?: string;
}) {
  const Link = useLink();
  const cls = cx(
    s.card,
    tone === "muted" && s.cardMuted,
    tone === "band" && s.cardBand,
    hero && s.cardHero,
    flush && s.cardFlush,
    (href || onClick) && s.cardInteractive,
    className,
  );
  if (href)
    return (
      <Link href={href} className={cls} style={style} {...rest}>
        {children}
      </Link>
    );
  const Tag: ElementType = as ?? (onClick ? "button" : "div");
  return (
    <Tag
      className={cls}
      style={style}
      onClick={onClick}
      type={Tag === "button" ? "button" : undefined}
      {...rest}
    >
      {children}
    </Tag>
  );
}

export function Stack({
  children,
  gap = 3,
  direction = "column",
  align,
  justify,
  wrap = false,
  as: Tag = "div",
  className,
  style,
}: {
  children: ReactNode;
  /** Steps of the spacing scale, 1 to 7. */
  gap?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  direction?: "column" | "row";
  align?: CSSProperties["alignItems"];
  justify?: CSSProperties["justifyContent"];
  wrap?: boolean;
  as?: ElementType;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <Tag
      className={cx(
        s.stack,
        direction === "row" && s.row,
        wrap && s.wrap,
        className,
      )}
      style={{
        gap: `var(--ui-space-${gap})`,
        alignItems: align,
        justifyContent: justify,
        ...style,
      }}
    >
      {children}
    </Tag>
  );
}

export function Grid({
  children,
  min = "260px",
  gap = 4,
  className,
}: {
  children: ReactNode;
  /** Minimum column width; columns fill the row. */
  min?: string;
  gap?: 1 | 2 | 3 | 4 | 5 | 6;
  className?: string;
}) {
  return (
    <div
      className={cx(s.grid, className)}
      style={
        {
          "--ui-grid-min": min,
          gap: `var(--ui-space-${gap})`,
        } as CSSProperties
      }
    >
      {children}
    </div>
  );
}

export const Divider = ({ className }: { className?: string }) => (
  <hr className={cx(s.divider, className)} />
);

export function PageHeader({
  title,
  eyebrow,
  description,
  actions,
  back,
  children,
}: {
  title: ReactNode;
  eyebrow?: string;
  description?: ReactNode;
  /** Buttons for the page's one or two actions. */
  actions?: ReactNode;
  /** A way back for detail pages. */
  back?: { href: string; label: string };
  /** Tabs or filters that belong to the whole page. */
  children?: ReactNode;
}) {
  const Link = useLink();
  return (
    <header className={s.header}>
      <div className={s.headerText}>
        {back && (
          <Link href={back.href} className={s.back}>
            <span aria-hidden>←</span> {back.label}
          </Link>
        )}
        {eyebrow && <p className={s.eyebrow}>{eyebrow}</p>}
        <h1 className={s.title}>{title}</h1>
        {description && <p className={s.description}>{description}</p>}
      </div>
      {actions && <div className={s.headerActions}>{actions}</div>}
      {children}
    </header>
  );
}

export function Section({
  title,
  meta,
  action,
  children,
  id,
  className,
}: {
  title?: ReactNode;
  /** A count or a one-line summary beside the title. */
  meta?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <section
      className={cx(s.section, className)}
      id={id}
      aria-label={typeof title === "string" ? title : undefined}
    >
      {(title || action) && (
        <div className={s.sectionHead}>
          <div>
            {title && <h2 className={s.sectionTitle}>{title}</h2>}
            {meta && <p className={s.sectionMeta}>{meta}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
