"use client";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { DeleteOutlined, EditOutlined, SwapOutlined } from "@ant-design/icons";
import {
  Button,
  Card,
  Field,
  FieldRow,
  FormActions,
  IconButton,
  Input,
  List,
  ListRow,
  Section,
  Select,
  Skeleton,
  Stack,
  Switch,
  useConfirm,
} from "../ui";
import { useSession } from "../SessionProvider";
import { apiFetch } from "../../lib/api";
import {
  CURRENCIES,
  DEFAULT_SETTINGS,
  Page,
  RateOverride,
  WalletSettings,
} from "../../lib/wallet";
import { errorText, fetchRatesFor, walletWrite } from "./data";

/** Fetched (provider) rate for reference: 1 base = ? quote. */
function useFetchedRate(base: string, quote: string) {
  const [rate, setRate] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    setRate(null);
    if (!base || !quote || base === quote) return;
    fetchRatesFor(base, quote)
      .then((r) => {
        if (cancelled || !r) return;
        const direct = r.base === base ? r.rates?.[quote] : undefined;
        const inverse = r.base === quote ? r.rates?.[base] : undefined;
        setRate(direct ?? (inverse ? 1 / inverse : null));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [base, quote]);
  return rate;
}

const fmtRate = (rate: number | null) =>
  rate == null ? "unavailable" : String(Number(rate.toPrecision(6)));

function FetchedRate({ base, quote }: { base: string; quote: string }) {
  const rate = useFetchedRate(base, quote);
  return <>Fetched: {fmtRate(rate)}</>;
}

const SETTING_TOGGLES: [keyof WalletSettings, string, string][] = [
  [
    "hide_balance",
    "Hide balances",
    "Mask totals and account balances until you reveal them.",
  ],
  ["hide_income", "Hide income", "Mask income figures in summaries."],
  [
    "treat_transfers_as_flow",
    "Count transfers as income and expense",
    "On account pages, money moved in or out counts as income or expense.",
  ],
];

export function WalletSettingsPanels({
  onSaved,
  onError,
}: {
  onSaved: (message: string) => void;
  onError: (message: string) => void;
}) {
  const confirm = useConfirm();
  const { user, refresh } = useSession();
  const [settings, setSettings] = useState<WalletSettings>();
  const [overrides, setOverrides] = useState<RateOverride[]>([]);
  const [base, setBase] = useState(user?.default_currency || "NPR");
  const [quote, setQuote] = useState("USD");
  const [rateText, setRateText] = useState("");
  const [rateError, setRateError] = useState("");
  const rateRef = useRef<HTMLInputElement>(null);
  const fetchedForm = useFetchedRate(base, quote);

  const load = useCallback(async () => {
    try {
      const [s, r] = await Promise.all([
        apiFetch<WalletSettings>("/api/v1/me/settings"),
        apiFetch<Page<RateOverride>>("/api/v1/me/rates"),
      ]);
      setSettings({ ...DEFAULT_SETTINGS, ...s });
      setOverrides(r.data);
    } catch (cause) {
      onError(errorText(cause, "Could not load wallet settings."));
    }
  }, [onError]);
  useEffect(() => {
    void load();
  }, [load]);

  const patch = async (change: Partial<WalletSettings>, message: string) => {
    if (!settings) return;
    const previous = settings;
    setSettings({ ...settings, ...change });
    try {
      const saved = await walletWrite<WalletSettings>(
        "/api/v1/me/settings",
        "PATCH",
        change,
      );
      setSettings({ ...DEFAULT_SETTINGS, ...saved });
      onSaved(message);
    } catch (cause) {
      setSettings(previous);
      onError(errorText(cause, "Could not save the setting."));
    }
  };

  const saveCurrency = async (currency: string) => {
    try {
      await walletWrite("/api/v1/me", "PATCH", { default_currency: currency });
      await refresh();
      onSaved(`Base currency set to ${currency}.`);
    } catch (cause) {
      onError(errorText(cause, "Could not change the base currency."));
    }
  };

  const saveRate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const rate = Number(rateText);
    setRateError("");
    if (base === quote) {
      setRateError("Choose two different currencies.");
      onError("Choose two different currencies.");
      return;
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      setRateError("Enter a rate greater than zero.");
      onError("Enter a rate greater than zero.");
      return;
    }
    try {
      await walletWrite(`/api/v1/me/rates/${base}/${quote}`, "PUT", { rate });
      setRateText("");
      onSaved(`Rate saved: 1 ${base} = ${rate} ${quote}.`);
      await load();
    } catch (cause) {
      onError(errorText(cause, "Could not save the rate."));
    }
  };

  const removeRate = async (o: RateOverride) => {
    if (
      !(await confirm({
        title: `Remove your ${o.base}→${o.quote} rate?`,
        description: "Totals go back to the daily fetched rate.",
        confirmLabel: "Remove rate",
        danger: true,
      }))
    )
      return;
    try {
      await walletWrite(`/api/v1/me/rates/${o.base}/${o.quote}`, "DELETE");
      onSaved("Rate removed.");
      await load();
    } catch (cause) {
      onError(errorText(cause, "Could not remove the rate."));
    }
  };

  return (
    <>
      <Section
        id="wallet"
        title="Wallet"
        meta="How totals and periods are worked out"
      >
        <Card>
          <Stack gap={4}>
            <FieldRow>
              <Field
                label="Base currency"
                hint="Totals across accounts and your overall balances use it."
              >
                {(a) => (
                  <Select
                    {...a}
                    value={user?.default_currency || "NPR"}
                    onChange={(e) => void saveCurrency(e.target.value)}
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field
                label="Month starts on day"
                hint="For example 25 if you are paid on the 25th."
              >
                {(a) => (
                  <Select
                    {...a}
                    value={settings?.month_start_day ?? 1}
                    disabled={!settings}
                    onChange={(e) =>
                      void patch(
                        { month_start_day: Number(e.target.value) },
                        "Month start day saved.",
                      )
                    }
                  >
                    {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </FieldRow>
            {settings ? (
              SETTING_TOGGLES.map(([key, label, help]) => (
                <Switch
                  key={key}
                  label={label}
                  description={help}
                  checked={Boolean(settings[key])}
                  onChange={() =>
                    void patch(
                      { [key]: !settings[key] } as Partial<WalletSettings>,
                      `${label}: ${settings[key] ? "off" : "on"}.`,
                    )
                  }
                />
              ))
            ) : (
              <Stack gap={2}>
                <Skeleton height={24} width="60%" />
                <Skeleton height={24} width="50%" />
                <Skeleton height={24} width="70%" />
              </Stack>
            )}
          </Stack>
        </Card>
      </Section>
      <Section
        id="rates"
        title="Exchange rates"
        meta="Your own rates win over the daily fetched ones"
      >
        <Stack gap={3}>
          {overrides.length > 0 && (
            <Card flush>
              <List aria-label="Your exchange rates">
                {overrides.map((o) => (
                  <li key={`${o.base}-${o.quote}`}>
                    <ListRow
                      leading={<SwapOutlined aria-hidden="true" />}
                      title={`1 ${o.base} = ${fmtRate(o.rate)} ${o.quote}`}
                      meta={<FetchedRate base={o.base} quote={o.quote} />}
                      trailing={
                        <Stack direction="row" gap={1}>
                          <IconButton
                            label={`Edit ${o.base} to ${o.quote} rate`}
                            icon={<EditOutlined />}
                            onClick={() => {
                              setBase(o.base);
                              setQuote(o.quote);
                              setRateText(String(o.rate));
                              rateRef.current?.focus();
                            }}
                          />
                          <IconButton
                            label={`Remove ${o.base} to ${o.quote} rate`}
                            icon={<DeleteOutlined />}
                            onClick={() => void removeRate(o)}
                          />
                        </Stack>
                      }
                    />
                  </li>
                ))}
              </List>
            </Card>
          )}
          <Card>
            <form onSubmit={saveRate} noValidate>
              <Stack gap={4}>
                <FieldRow>
                  <Field label="From">
                    {(a) => (
                      <Select
                        {...a}
                        value={base}
                        onChange={(e) => setBase(e.target.value)}
                      >
                        {CURRENCIES.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  <Field label="To">
                    {(a) => (
                      <Select
                        {...a}
                        value={quote}
                        onChange={(e) => setQuote(e.target.value)}
                      >
                        {CURRENCIES.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  <Field
                    label={`Rate (1 ${base} = ? ${quote})`}
                    hint={`Fetched rate for reference: 1 ${base} = ${base === quote ? "1" : fmtRate(fetchedForm)} ${quote}`}
                    error={rateError}
                  >
                    {(a) => (
                      <Input
                        {...a}
                        ref={rateRef}
                        inputMode="decimal"
                        autoComplete="off"
                        value={rateText}
                        placeholder={
                          fetchedForm != null
                            ? fmtRate(fetchedForm)
                            : "e.g. 133.5"
                        }
                        onChange={(e) => setRateText(e.target.value)}
                      />
                    )}
                  </Field>
                </FieldRow>
                <FormActions
                  primary={
                    <Button variant="primary" type="submit">
                      Save rate
                    </Button>
                  }
                />
              </Stack>
            </form>
          </Card>
        </Stack>
      </Section>
    </>
  );
}
