# Settlr UI library (web)

Pure React components styled with CSS modules and the `--st-*` colour tokens
(theme/theme.json) plus the scales in `tokens.css`. No Next.js imports: the
app wraps itself in `<UiProvider link={HoverLink}>` once, and every link in
here (Button href, ListRow href, Card href, Menu item href, PageHeader back)
uses that. See `settlr-design/docs/LAYOUT_SPEC.md` for when to use what.

Import everything from `components/ui`:

```tsx
import {
  PageHeader,
  Section,
  Card,
  ListRow,
  Amount,
  Button,
} from "../../components/ui";
```

## Layout

- `PageHeader({ title, eyebrow?, description?, actions?, back?: {href,label}, children? })`:
  the top of every page; `actions` holds one or two Buttons; `children` holds
  Tabs or a ChipRow that belongs to the whole page.
- `Section({ title?, meta?, action?, children, id? })`: a titled block; `meta` is a
  count or a one-line summary.
- `Card({ children, tone?: "surface"|"muted"|"band", hero?, flush?, href?, onClick? })`:
  `flush` for cards that hold a `List`; `hero` for the headline card; `band`
  for the dark brand card.
- `Stack({ gap?: 1..7, direction?, align?, justify?, wrap? })`, `Grid({ min?, gap? })`, `Divider`.

## Data

- `Amount({ minor, currency, tone?: "in"|"out"|"neutral"|"warn"|"auto", sign?: "none"|"auto"|"always", size?: "body"|"title"|"display", hidden? })`
  and `formatAmount(minor, currency, { sign })`. Always pass the currency.
- `Stat({ label, value, hint?, icon? })`: one figure; put two or three in a `Grid min="200px"`.
- `ListRow({ leading?, title, meta?, trailing?, href?, onClick?, chevron?, selected? })`
  inside `<List><li>…</li></List>`. `leading` is an `Avatar` or an icon;
  `trailing` is an `Amount` and/or a `Badge`.
- `Avatar({ name, src?, size?, tone? })`, `Badge({ tone?, children })`.
- `IconTile({ icon, tone?: "brand"|"muted"|"positive"|"negative"|"warning" })`:
  the 40px tile for a row's `leading` slot when there is no person to show
  (a group, an event, a notification). Pages do not draw their own.
- `Progress({ value, max?, label })`: warns at 80 %, over at 100 %.
- `Skeleton({ width?, height?, circle? })` and `SkeletonRows({ count? })` for loading.
- `EmptyState({ icon?, title, text?, action? })`, `ErrorState({ title?, message, retry?, back? })`,
  `InlineError({ message, onDismiss? })` for action errors beside a list.

## Controls

- `Button({ variant?: "primary"|"secondary"|"ghost"|"danger", size?: "sm"|"md"|"lg", full?, icon?, loading?, href? })`.
  One primary per view. `loading` disables and shows a spinner.
- `IconButton({ label, icon, variant?, size?, href? })`: `label` is required.
- `Chip({ selected, onClick, children, icon?, count? })` in a `ChipRow({ label })` for filters.
- `Tabs({ tabs: [{id,label,count?}], value, onChange, label, panelId? })`: views of one page.
  With `panelId`, every tab gets `aria-controls={panelId}` and the id
  `${panelId}-tab-${tab.id}`; give the panel `id={panelId}` and
  `aria-labelledby={`${panelId}-tab-${value}`}`.
- `Segmented({ options, value, onChange, label })`: a mode picker inside a form.
- `Switch({ checked, onChange, label, description? })`.
- `Menu({ trigger: (props) => <IconButton {...props} …/>, items: [{label,onSelect|href,icon?,danger?} | "separator"], label })`.
  Escape and choosing an item close it and return focus to the trigger.

## Forms

- `Field({ label, hint?, error?, optional?, children })`: pass a function child
  to receive `{ id, aria-describedby, aria-invalid }` for the control:
  ```tsx
  <Field label="Description" error={errors.description}>
    {(a) => <Input {...a} name="description" required />}
  </Field>
  ```
- `Input`, `Select`, `Textarea`, `AmountInput({ currency })` (major units, the
  code shown inside the box), `Checkbox({ label })`, `FieldRow` for side by side.
- `FormActions({ primary, secondary?, error? })` ends every form.

## Overlays

- `Sheet({ title, description?, onClose, children, footer?, wide?, guardDirty? })`:
  right-hand panel on desktop, bottom sheet on phones; forms live here.
- `Dialog({ title, description?, onClose, children?, actions? })`: a question.
- `ConfirmProvider` + `useConfirm()({ title, description, confirmLabel?, danger?, requireText? })`
  returns a Promise<boolean>.
- `ToastProvider` + `useToast()({ message, tone?, action? })` for success notes.

## Rules for pages

- A page composes these; it does not write colour, font or spacing values.
  Page-specific layout goes in a `page.module.css` beside the page using the
  `--ui-*` and `--st-*` variables.
- Keep the page's data loading (`usePageData`, `lib/`) and the `name`
  attributes and testids tests rely on.
- Loading shows `SkeletonRows`; failure shows `ErrorState` with `retry`;
  nothing shows `EmptyState` with the one action that fixes it.
