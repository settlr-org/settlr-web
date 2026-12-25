"use client";
import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import s from "./Controls.module.css";
import { useLink } from "./Link";

const cx = (...names: Array<string | false | undefined>) =>
  names.filter(Boolean).join(" ");

/** A toggle pill, for filters and multi-select. */
export function Chip({
  selected = false,
  onClick,
  children,
  icon,
  count,
  className,
  ...rest
}: {
  selected?: boolean;
  onClick?: () => void;
  children: ReactNode;
  icon?: ReactNode;
  count?: number;
  className?: string;
  "data-testid"?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={cx(s.chip, className)}
      aria-pressed={selected}
      onClick={onClick}
      {...rest}
    >
      {icon}
      {children}
      {count !== undefined && <span className={s.chipCount}>{count}</span>}
    </button>
  );
}

export const ChipRow = ({
  children,
  label,
  className,
}: {
  children: ReactNode;
  label: string;
  className?: string;
}) => (
  <div className={cx(s.chipRow, className)} role="group" aria-label={label}>
    {children}
  </div>
);

export type TabItem<T extends string> = {
  id: T;
  label: ReactNode;
  count?: number;
};

/** Tabs switching between views of one page; arrow keys move between them. */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  panelId,
  className,
}: {
  tabs: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  /** Id of the panel the tabs switch; wires aria-controls and tab ids. */
  panelId?: string;
  className?: string;
}) {
  const refs = useRef<Map<T, HTMLButtonElement>>(new Map());
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const delta =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = tabs[(index + delta + tabs.length) % tabs.length];
    onChange(next.id);
    refs.current.get(next.id)?.focus();
  };
  return (
    <div className={cx(s.tabs, className)} role="tablist" aria-label={label}>
      {tabs.map((tab, index) => (
        <button
          key={tab.id}
          ref={(el) => {
            if (el) refs.current.set(tab.id, el);
          }}
          type="button"
          role="tab"
          id={panelId ? `${panelId}-tab-${tab.id}` : undefined}
          aria-controls={panelId}
          className={s.tab}
          aria-selected={tab.id === value}
          tabIndex={tab.id === value ? 0 : -1}
          onClick={() => onChange(tab.id)}
          onKeyDown={(event) => onKeyDown(event, index)}
          data-testid={`tab-${tab.id}`}
        >
          {tab.label}
          {tab.count !== undefined && (
            <span className={s.chipCount}>{tab.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

/** A small set of exclusive options, like a mode picker. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: { id: T; label: ReactNode }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div
      className={cx(s.segmented, className)}
      role="radiogroup"
      aria-label={label}
    >
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          className={s.segment}
          aria-checked={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  className,
  ...rest
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  className?: string;
  "data-testid"?: string;
  disabled?: boolean;
}) {
  return (
    <label className={cx(s.switch, className)}>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        {...rest}
      />
      <span className={s.switchTrack} aria-hidden />
      <span>
        {label}
        {description && (
          <span className={s.switchDescription}>{description}</span>
        )}
      </span>
    </label>
  );
}

export type MenuItem =
  | {
      label: ReactNode;
      onSelect?: () => void;
      href?: string;
      icon?: ReactNode;
      danger?: boolean;
    }
  | "separator";

/** A dropdown of actions behind one trigger. */
export function Menu({
  trigger,
  items,
  align = "right",
  label,
}: {
  /** Receives open state and the props to spread on the trigger button. */
  trigger: (props: {
    open: boolean;
    "aria-haspopup": "menu";
    "aria-expanded": boolean;
    "aria-controls": string;
    onClick: () => void;
  }) => ReactNode;
  items: MenuItem[];
  align?: "left" | "right";
  label: string;
}) {
  const Link = useLink();
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  /** Closes and puts focus back on the trigger (Escape, choosing an item). */
  const dismiss = () => {
    setOpen(false);
    root.current?.querySelector<HTMLElement>("[aria-haspopup=menu]")?.focus();
  };
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    const first = root.current?.querySelector<HTMLElement>("[role=menuitem]");
    first?.focus();
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const move = (event: KeyboardEvent<HTMLUListElement>) => {
    const delta =
      event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const nodes = Array.from(
      root.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [],
    );
    const index = nodes.indexOf(document.activeElement as HTMLElement);
    nodes[(index + delta + nodes.length) % nodes.length]?.focus();
  };
  return (
    <div className={s.menu} ref={root}>
      {trigger({
        open,
        "aria-haspopup": "menu",
        "aria-expanded": open,
        "aria-controls": id,
        onClick: () => setOpen((o) => !o),
      })}
      {open && (
        <ul
          id={id}
          role="menu"
          aria-label={label}
          className={cx(s.menuList, align === "left" && s.menuLeft)}
          onKeyDown={move}
        >
          {items.map((item, index) =>
            item === "separator" ? (
              <li key={index} role="separator" className={s.menuSeparator} />
            ) : (
              <li key={index} role="none">
                {item.href ? (
                  <Link
                    href={item.href}
                    role="menuitem"
                    className={cx(s.menuItem, item.danger && s.menuItemDanger)}
                    onClick={dismiss}
                  >
                    {item.icon}
                    {item.label}
                  </Link>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    className={cx(s.menuItem, item.danger && s.menuItemDanger)}
                    onClick={() => {
                      dismiss();
                      item.onSelect?.();
                    }}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                )}
              </li>
            ),
          )}
        </ul>
      )}
    </div>
  );
}
