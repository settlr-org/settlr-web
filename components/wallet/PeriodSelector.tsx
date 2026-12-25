"use client";
import { FormEvent, useState } from "react";
import {
  CalendarOutlined,
  LeftOutlined,
  RightOutlined,
} from "@ant-design/icons";
import {
  Button,
  Dialog,
  Field,
  FieldRow,
  FormActions,
  IconButton,
  Input,
  Stack,
} from "../ui";
import {
  customPeriod,
  dateInput,
  Period,
  periodContaining,
  periodLabel,
  shiftPeriod,
} from "../../lib/wallet";

/** Month stepper (honours month_start_day) with a custom-range dialog. */
export function PeriodSelector({
  period,
  startDay,
  onChange,
}: {
  period: Period;
  startDay: number;
  onChange: (period: Period) => void;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const lastDay = new Date(
    period.to.getFullYear(),
    period.to.getMonth(),
    period.to.getDate() - 1,
  );
  const close = () => {
    setOpen(false);
    setError("");
  };

  const apply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next = customPeriod(String(data.get("from")), String(data.get("to")));
    if (!next) {
      setError("Choose a start date on or before the end date.");
      return;
    }
    close();
    onChange(next);
  };

  return (
    <Stack direction="row" align="center" gap={1}>
      <IconButton
        label="Previous period"
        icon={<LeftOutlined />}
        onClick={() => onChange(shiftPeriod(period, -1, startDay))}
      />
      <Button
        icon={<CalendarOutlined />}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Period: ${periodLabel(period)}. Choose a custom range`}
        onClick={() => setOpen(true)}
      >
        {periodLabel(period)}
      </Button>
      <IconButton
        label="Next period"
        icon={<RightOutlined />}
        onClick={() => onChange(shiftPeriod(period, 1, startDay))}
      />
      {open && (
        <Dialog
          title="Custom range"
          description="Show any run of days instead of a month."
          onClose={close}
        >
          <form onSubmit={apply}>
            <Stack gap={3}>
              <FieldRow>
                <Field label="From">
                  {(a) => (
                    <Input
                      {...a}
                      type="date"
                      name="from"
                      defaultValue={dateInput(period.from)}
                      required
                      data-autofocus
                    />
                  )}
                </Field>
                <Field label="To">
                  {(a) => (
                    <Input
                      {...a}
                      type="date"
                      name="to"
                      defaultValue={dateInput(lastDay)}
                      required
                    />
                  )}
                </Field>
              </FieldRow>
              <FormActions
                error={error}
                primary={
                  <Button variant="primary" type="submit">
                    Apply range
                  </Button>
                }
                secondary={
                  <Button
                    type="button"
                    onClick={() => {
                      close();
                      onChange(periodContaining(new Date(), startDay));
                    }}
                  >
                    This month
                  </Button>
                }
              />
            </Stack>
          </form>
        </Dialog>
      )}
    </Stack>
  );
}
