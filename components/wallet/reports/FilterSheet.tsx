"use client";
import { FormEvent, useState } from "react";
import {
  Button,
  Checkbox,
  Chip,
  ChipRow,
  Field,
  FieldRow,
  FormActions,
  Input,
  Sheet,
  Stack,
} from "../../ui";
import { clearFilters, type ReportFilters } from "../../../lib/reports";
import {
  parseAmount,
  type Account,
  type Tag,
  type TxnType,
  type WalletCategory,
} from "../../../lib/wallet";

const TYPES: { value: TxnType; label: string }[] = [
  { value: "EXPENSE", label: "Expenses" },
  { value: "INCOME", label: "Income" },
  { value: "TRANSFER", label: "Transfers" },
];

const toggle = (list: string[], id: string) =>
  list.includes(id) ? list.filter((v) => v !== id) : [...list, id];

function Checks({
  legend,
  items,
  selected,
  onToggle,
}: {
  legend: string;
  items: { id: string; name: string }[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <Field label={legend} hint={items.length === 0 ? "None yet." : undefined}>
      {items.length > 0 && (
        <Stack gap={1}>
          {items.map((item) => (
            <Checkbox
              key={item.id}
              label={item.name}
              checked={selected.includes(item.id)}
              onChange={() => onToggle(item.id)}
            />
          ))}
        </Stack>
      )}
    </Field>
  );
}

/** All report filters in one sheet; nothing applies until "Apply". */
export function FilterSheet({
  filters,
  accounts,
  categories,
  tags,
  onApply,
  onClose,
}: {
  filters: ReportFilters;
  accounts: Account[];
  categories: WalletCategory[];
  tags: Tag[];
  onApply: (next: ReportFilters) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(filters);
  const [error, setError] = useState("");
  const set = (patch: Partial<ReportFilters>) =>
    setDraft((d) => ({ ...d, ...patch }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const bad = (v: string) => v.trim() !== "" && (parseAmount(v) ?? -1) < 0;
    if (bad(draft.min) || bad(draft.max)) {
      setError("Enter amounts as plain numbers, like 12.50.");
      return;
    }
    if (
      draft.min &&
      draft.max &&
      (parseAmount(draft.min) ?? 0) > (parseAmount(draft.max) ?? 0)
    ) {
      setError("The minimum amount must not be above the maximum.");
      return;
    }
    onApply({
      ...draft,
      min: draft.min.trim(),
      max: draft.max.trim(),
      q: draft.q.trim(),
      exclQ: draft.exclQ.trim(),
    });
  };

  return (
    <Sheet
      wide
      guardDirty={false}
      title="Filters"
      description="Narrow the report. The same filters apply to the chart, the totals and the list."
      onClose={onClose}
    >
      <form onSubmit={submit} noValidate>
        <Stack gap={4}>
          <Field label="Type">
            <ChipRow label="Type">
              {TYPES.map((t) => (
                <Chip
                  key={t.value}
                  selected={draft.types.includes(t.value)}
                  onClick={() =>
                    set({ types: toggle(draft.types, t.value) as TxnType[] })
                  }
                >
                  {t.label}
                </Chip>
              ))}
            </ChipRow>
          </Field>
          <Checks
            legend="Accounts"
            items={accounts.map((a) => ({ id: a.id, name: a.name }))}
            selected={draft.accounts}
            onToggle={(id) => set({ accounts: toggle(draft.accounts, id) })}
          />
          <Checks
            legend="Categories"
            items={[
              { id: "none", name: "Uncategorized" },
              ...categories.map((c) => ({ id: c.id, name: c.name })),
            ]}
            selected={draft.categories}
            onToggle={(id) => set({ categories: toggle(draft.categories, id) })}
          />
          <Checks
            legend="Only with tags"
            items={tags.map((t) => ({ id: t.id, name: `#${t.name}` }))}
            selected={draft.tags}
            onToggle={(id) => set({ tags: toggle(draft.tags, id) })}
          />
          <Checks
            legend="Without tags"
            items={tags.map((t) => ({ id: t.id, name: `#${t.name}` }))}
            selected={draft.exclTags}
            onToggle={(id) => set({ exclTags: toggle(draft.exclTags, id) })}
          />
          <FieldRow>
            <Field label="Minimum amount">
              {(a) => (
                <Input
                  {...a}
                  name="min"
                  inputMode="decimal"
                  value={draft.min}
                  onChange={(e) => set({ min: e.target.value })}
                  placeholder="0.00"
                />
              )}
            </Field>
            <Field label="Maximum amount">
              {(a) => (
                <Input
                  {...a}
                  name="max"
                  inputMode="decimal"
                  value={draft.max}
                  onChange={(e) => set({ max: e.target.value })}
                  placeholder="No limit"
                />
              )}
            </Field>
          </FieldRow>
          <FieldRow>
            <Field label="Keywords (all must match)">
              {(a) => (
                <Input
                  {...a}
                  name="q"
                  value={draft.q}
                  maxLength={200}
                  onChange={(e) => set({ q: e.target.value })}
                  placeholder="rent march"
                />
              )}
            </Field>
            <Field label="Exclude keywords (any excludes)">
              {(a) => (
                <Input
                  {...a}
                  name="excl_q"
                  value={draft.exclQ}
                  maxLength={200}
                  onChange={(e) => set({ exclQ: e.target.value })}
                  placeholder="refund"
                />
              )}
            </Field>
          </FieldRow>
          <Field label="Include">
            <Stack gap={1}>
              <Checkbox
                label="Group shares"
                checked={draft.groupShares}
                onChange={(e) => set({ groupShares: e.target.checked })}
              />
              <Checkbox
                label="Planned (not yet paid)"
                checked={draft.planned === "all"}
                onChange={(e) =>
                  set({ planned: e.target.checked ? "all" : "false" })
                }
              />
              <Checkbox
                label="Hide adjustments (opening balances, corrections)"
                checked={draft.hideAdjustments}
                onChange={(e) => set({ hideAdjustments: e.target.checked })}
              />
            </Stack>
          </Field>
          <FormActions
            error={error}
            primary={
              <Button variant="primary" type="submit">
                Apply filters
              </Button>
            }
            secondary={
              <>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setDraft(clearFilters(draft))}
                >
                  Reset
                </Button>
                <Button type="button" onClick={onClose}>
                  Cancel
                </Button>
              </>
            }
          />
        </Stack>
      </form>
    </Sheet>
  );
}
