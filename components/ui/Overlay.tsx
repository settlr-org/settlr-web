"use client";
import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import s from "./Overlay.module.css";
import { Button, IconButton } from "./Button";
import { Input } from "./Form";

const cx = (...names: Array<string | false | undefined>) =>
  names.filter(Boolean).join(" ");

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Focus trap, Escape, scroll lock and focus restore shared by Sheet and Dialog. */
function useModalBehaviour(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const node = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    const preferred = node?.querySelector<HTMLElement>("[data-autofocus]");
    (preferred ?? node?.querySelector<HTMLElement>(FOCUSABLE))?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // Only the topmost dialog answers Escape (a confirm over a sheet).
        const dialogs = document.querySelectorAll('[role="dialog"]');
        if (dialogs[dialogs.length - 1] !== node) return;
        event.stopPropagation();
        close.current();
      }
      if (event.key === "Tab" && node) {
        const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE));
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      previous?.focus?.();
    };
  }, []);
  return ref;
}

/**
 * True when typing into this element is an edit worth guarding: a real form
 * field, not a search box, a listbox filter, or one marked data-no-dirty.
 */
export function isFormEdit(target: HTMLElement | null): boolean {
  if (!target || !target.closest("form")) return false;
  const field = target as HTMLInputElement;
  if (field.type === "search" || field.hasAttribute("data-no-dirty"))
    return false;
  if (target.closest('[role="listbox"],[role="combobox"],[data-no-dirty]'))
    return false;
  return true;
}

/** Asks before an implicit close throws away what the user typed. */
function useDirtyGuard(onClose: () => void, guard: boolean) {
  const confirm = useContext(ConfirmContext);
  const dirty = useRef(false);
  const requestClose = useCallback(async () => {
    if (guard && dirty.current && confirm) {
      const discard = await confirm({
        title: "Discard changes?",
        description: "What you entered here has not been saved.",
        confirmLabel: "Discard",
        danger: true,
      });
      if (!discard) return;
    }
    onClose();
  }, [confirm, guard, onClose]);
  const markDirty = (event: { target: EventTarget | null }) => {
    if (isFormEdit(event.target as HTMLElement | null)) dirty.current = true;
  };
  return { requestClose, markDirty };
}

/** A panel from the right on desktop, from the bottom on phones. */
export function Sheet({
  title,
  description,
  onClose,
  children,
  footer,
  wide = false,
  guardDirty = true,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** Ask "Discard changes?" before Escape or the backdrop closes an edited form. */
  guardDirty?: boolean;
  className?: string;
}) {
  const { requestClose, markDirty } = useDirtyGuard(onClose, guardDirty);
  const ref = useModalBehaviour(() => void requestClose());
  const titleId = useId();
  return (
    <>
      <div
        className={s.backdrop}
        data-backdrop
        onClick={() => void requestClose()}
        aria-hidden
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cx(s.sheet, wide && s.sheetWide, className)}
        onChange={markDirty}
      >
        <div className={s.sheetHead}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 className={s.sheetTitle} id={titleId}>
              {title}
            </h2>
            {description && <p className={s.sheetDescription}>{description}</p>}
          </div>
          <IconButton
            label="Close"
            icon={<span aria-hidden>✕</span>}
            onClick={() => void requestClose()}
          />
        </div>
        <div className={s.sheetBody}>{children}</div>
        {footer && <div className={s.sheetFoot}>{footer}</div>}
      </div>
    </>
  );
}

/** A small centred dialog for a question or a short form. */
export function Dialog({
  title,
  description,
  onClose,
  children,
  actions,
  guardDirty = false,
}: {
  title: ReactNode;
  description?: ReactNode;
  onClose: () => void;
  children?: ReactNode;
  actions?: ReactNode;
  guardDirty?: boolean;
}) {
  const { requestClose, markDirty } = useDirtyGuard(onClose, guardDirty);
  const ref = useModalBehaviour(() => void requestClose());
  const titleId = useId();
  return (
    <>
      <div
        className={s.backdrop}
        data-backdrop
        onClick={() => void requestClose()}
        aria-hidden
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={s.dialog}
        onChange={markDirty}
      >
        <div className={s.sheetHead}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 className={s.sheetTitle} id={titleId}>
              {title}
            </h2>
            {description && <p className={s.sheetDescription}>{description}</p>}
          </div>
        </div>
        {children && <div className={s.sheetBody}>{children}</div>}
        {actions && <div className={s.sheetFoot}>{actions}</div>}
      </div>
    </>
  );
}

export type ConfirmOptions = {
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  /** The word the user must type before confirming, for destructive actions. */
  requireText?: string;
};
type Confirm = (options: ConfirmOptions) => Promise<boolean>;
const ConfirmContext = createContext<Confirm | undefined>(undefined);

/** Typed-confirmation check: case-insensitive, ignores surrounding spaces. */
export const matchesConfirmText = (typed: string, required?: string) =>
  !required || typed.trim().toLowerCase() === required.toLowerCase();

export function ConfirmProvider({ children }: { children: ReactNode }) {
  type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };
  const [pending, setPending] = useState<Pending>();
  const [typed, setTyped] = useState("");
  const current = useRef<Pending>(undefined);
  const confirm = useCallback<Confirm>(
    (options) =>
      new Promise((resolve) => {
        current.current?.resolve(false);
        const next = { ...options, resolve };
        current.current = next;
        setTyped("");
        setPending(next);
      }),
    [],
  );
  const close = (ok: boolean) => {
    const open = current.current;
    if (!open) return;
    current.current = undefined;
    open.resolve(ok);
    setPending(undefined);
  };
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending && (
        <Dialog
          title={pending.title}
          description={pending.description}
          onClose={() => close(false)}
          actions={
            <div style={{ display: "flex", gap: 8 }}>
              <Button full onClick={() => close(false)}>
                Cancel
              </Button>
              <Button
                full
                variant={pending.danger ? "danger" : "primary"}
                disabled={!matchesConfirmText(typed, pending.requireText)}
                onClick={() => close(true)}
              >
                {pending.confirmLabel || "Confirm"}
              </Button>
            </div>
          }
        >
          {pending.requireText && (
            <label style={{ display: "block", font: "var(--ui-meta)" }}>
              Type {pending.requireText} to confirm
              <Input
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                data-autofocus
                style={{ marginTop: 6 }}
              />
            </label>
          )}
        </Dialog>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): Confirm {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm needs a ConfirmProvider");
  return confirm;
}

type Toast = {
  id: number;
  message: ReactNode;
  tone: "neutral" | "negative";
  action?: { label: string; onClick: () => void };
};
type ShowToast = (
  toast: Omit<Toast, "id" | "tone"> & { tone?: Toast["tone"] },
) => void;
const ToastContext = createContext<ShowToast | undefined>(undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const show = useCallback<ShowToast>((toast) => {
    const id = Date.now() + Math.random();
    setToasts((list) => [
      ...list,
      { ...toast, tone: toast.tone ?? "neutral", id },
    ]);
    setTimeout(
      () => setToasts((list) => list.filter((t) => t.id !== id)),
      toast.action ? 6000 : 3200,
    );
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className={s.toasts} role="status" aria-live="polite">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={cx(
              s.toast,
              toast.tone === "negative" && s.toastNegative,
            )}
          >
            <span>{toast.message}</span>
            {toast.action && (
              <button
                type="button"
                className={s.toastAction}
                onClick={() => {
                  toast.action?.onClick();
                  setToasts((list) => list.filter((t) => t.id !== toast.id));
                }}
              >
                {toast.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ShowToast {
  const show = useContext(ToastContext);
  if (!show) throw new Error("useToast needs a ToastProvider");
  return show;
}
