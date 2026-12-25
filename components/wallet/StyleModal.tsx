"use client";
import { FormEvent, useState } from "react";
import { Button, Field, FormActions, Input, Sheet, Stack } from "../ui";
import { suggestColour } from "../../lib/wallet";
import { errorText, walletWrite } from "./data";
import { ColourPicker, IconPicker } from "./Pickers";

/** Rename, recolour and re-icon a category or tag. */
export function StyleModal({
  kind,
  item,
  onClose,
  onSaved,
}: {
  kind: "category" | "tag";
  item: { id: string; name: string; color?: string; icon?: string };
  onClose: () => void;
  onSaved: (name: string) => void | Promise<void>;
}) {
  const [color, setColor] = useState(item.color || suggestColour(0));
  const [icon, setIcon] = useState(item.icon || "tag");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(
      new FormData(event.currentTarget).get("name") || "",
    ).trim();
    if (!name) {
      setError("Name is required.");
      return;
    }
    setBusy(true);
    try {
      await walletWrite(
        `/api/v1/${kind === "tag" ? "tags" : "categories"}/${item.id}`,
        "PATCH",
        { name, color, icon },
      );
      await onSaved(name);
    } catch (cause) {
      setError(errorText(cause, `Could not save the ${kind}.`));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      title={`Edit ${kind}`}
      description="Changes apply everywhere it is used."
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <Stack gap={4}>
          <Field label="Name">
            {(a) => (
              <Input
                {...a}
                name="name"
                defaultValue={item.name}
                maxLength={kind === "tag" ? 50 : 100}
                required
                data-autofocus
              />
            )}
          </Field>
          <ColourPicker value={color} onChange={setColor} />
          <IconPicker value={icon} color={color} onChange={setIcon} />
          <FormActions
            error={error}
            primary={
              <Button variant="primary" type="submit" loading={busy}>
                Save
              </Button>
            }
            secondary={
              <Button type="button" onClick={onClose}>
                Cancel
              </Button>
            }
          />
        </Stack>
      </form>
    </Sheet>
  );
}
