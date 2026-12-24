"use client";
import {
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  forwardRef,
  useId,
} from "react";
import s from "./Form.module.css";

const cx = (...names: Array<string | false | undefined>) =>
  names.filter(Boolean).join(" ");

/** Label, control, hint and error as one unit; wires the ids for assistive tech. */
export function Field({
  label,
  hint,
  error,
  optional = false,
  children,
  className,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  optional?: boolean;
  /** A function receives the ids to spread on the control. */
  children:
    | ReactNode
    | ((props: {
        id: string;
        "aria-describedby"?: string;
        "aria-invalid"?: boolean;
      }) => ReactNode);
  className?: string;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [hint && hintId, error && errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cx(s.field, className)}>
      <label className={s.label} htmlFor={id}>
        <span>{label}</span>
        {optional && <span className={s.optional}>Optional</span>}
      </label>
      {typeof children === "function"
        ? children({
            id,
            "aria-describedby": describedBy,
            "aria-invalid": error ? true : undefined,
          })
        : children}
      {hint && (
        <span className={s.hint} id={hintId}>
          {hint}
        </span>
      )}
      {error && (
        <span className={s.error} id={errorId} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement>
>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cx(s.control, className)} {...rest} />;
});

export const Select = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement>
>(function Select({ className, ...rest }, ref) {
  return <select ref={ref} className={cx(s.control, className)} {...rest} />;
});

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cx(s.control, className)} {...rest} />;
});

/** A major-unit amount with the currency code shown inside the box. */
export const AmountInput = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { currency: string }
>(function AmountInput({ currency, className, ...rest }, ref) {
  return (
    <span className={s.amountWrap}>
      <span className={s.amountCode} aria-hidden>
        {currency}
      </span>
      <input
        ref={ref}
        type="number"
        inputMode="decimal"
        step="0.01"
        min="0"
        placeholder="0.00"
        className={cx(s.control, s.amountInput, className)}
        {...rest}
      />
    </span>
  );
});

export function Checkbox({
  label,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className={cx(s.checkbox, className)}>
      <input type="checkbox" {...rest} />
      <span>{label}</span>
    </label>
  );
}

/** Two or three fields side by side where the width allows. */
export const FieldRow = ({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) => <div className={cx(s.fieldRow, className)}>{children}</div>;

/** The end of every form: an error, then the primary and secondary buttons. */
export function FormActions({
  primary,
  secondary,
  error,
  className,
}: {
  primary: ReactNode;
  secondary?: ReactNode;
  error?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx(s.actions, className)}>
      {error && (
        <span className={s.error} role="alert">
          {error}
        </span>
      )}
      <div className={s.actionsRow}>
        {secondary}
        {primary}
      </div>
    </div>
  );
}
