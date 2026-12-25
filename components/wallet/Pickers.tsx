"use client";
import { useId } from "react";
import { Stack } from "../ui";
import { useRovingKeys } from "../RovingRadios";
import { PALETTE } from "../../lib/wallet";
import { ICON_CHOICES, ItemTile } from "./icons";
import s from "./wallet.module.css";

export function ColourPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (stored: string) => void;
}) {
  const labelId = useId();
  const values = PALETTE.map((p) => p.stored);
  const selected = values.find((v) => v.toLowerCase() === value.toLowerCase());
  const roving = useRovingKeys(values, selected ?? values[0], onChange);
  return (
    <Stack gap={2}>
      <span className={s.pickerLabel} id={labelId}>
        Colour
      </span>
      <div
        className={s.swatches}
        role="radiogroup"
        aria-labelledby={labelId}
        ref={roving.ref}
        onKeyDown={roving.onKeyDown}
      >
        {PALETTE.map((p, index) => {
          const on = p.stored === selected || (!selected && index === 0);
          return (
            <button
              key={p.key}
              type="button"
              role="radio"
              aria-checked={p.stored === selected}
              aria-label={p.label}
              tabIndex={on ? 0 : -1}
              className={s.swatch}
              style={{ ["--swatch" as string]: p.css }}
              onClick={() => onChange(p.stored)}
            />
          );
        })}
      </div>
    </Stack>
  );
}

export function IconPicker({
  value,
  color,
  onChange,
}: {
  value: string;
  color?: string;
  onChange: (icon: string) => void;
}) {
  const labelId = useId();
  const choices = ICON_CHOICES.includes(value)
    ? ICON_CHOICES
    : [value, ...ICON_CHOICES];
  const roving = useRovingKeys(choices, value, onChange);
  return (
    <Stack gap={2}>
      <span className={s.pickerLabel} id={labelId}>
        Icon
      </span>
      <div
        className={s.swatches}
        role="radiogroup"
        aria-labelledby={labelId}
        ref={roving.ref}
        onKeyDown={roving.onKeyDown}
      >
        {choices.map((name) => (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={value === name}
            aria-label={name.replace(/-/g, " ")}
            tabIndex={value === name ? 0 : -1}
            className={s.iconChoice}
            onClick={() => onChange(name)}
          >
            <ItemTile icon={name} color={value === name ? color : undefined} />
          </button>
        ))}
      </div>
    </Stack>
  );
}
