"use client";
import {
  BankOutlined,
  BellOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  DesktopOutlined,
  DownloadOutlined,
  LockOutlined,
  LogoutOutlined,
  MobileOutlined,
  SafetyCertificateOutlined,
  SwapOutlined,
  UserOutlined,
  WalletOutlined,
} from "@ant-design/icons";
import { useRouter } from "next/navigation";
import { FormEvent, type ReactNode, useCallback, useState } from "react";
import { PasswordInput } from "../../components/PasswordInput";
import { useSession } from "../../components/SessionProvider";
import { PageTitle } from "../../components/shell/AppShell";
import {
  Avatar,
  Badge,
  Button,
  Card,
  ErrorState,
  Field,
  FieldRow,
  FormActions,
  IconButton,
  InlineError,
  Input,
  List,
  ListRow,
  PageHeader,
  Section,
  Skeleton,
  SkeletonRows,
  Stack,
  Switch,
  useConfirm,
  useToast,
} from "../../components/ui";
import { usePageData } from "../../components/usePageData";
import { WalletSettingsPanels } from "../../components/wallet/WalletSettingsPanels";
import { apiDownload, apiFetch, readApiCache } from "../../lib/api";
import { formatDate, formatDateTime } from "../../lib/dates";
import { EXPORTS, type ExportOption } from "../../lib/exports";
import { deviceLabel, displayIp, isMobileAgent } from "../../lib/types";
import s from "./page.module.css";

type Prefs = {
  email_enabled: boolean;
  push_enabled: boolean;
  friend_request_enabled: boolean;
  expense_enabled: boolean;
  settlement_enabled: boolean;
};
type Session = {
  id: string;
  user_agent: string;
  ip: string;
  created_at: string;
  last_used_at: string;
  expires_at: string;
  revoked_at?: string;
};
type Payment = {
  bank_qr_url: string;
  bank_name: string;
  payment_handle: string;
};

const PREF_ROWS: [keyof Prefs, string, string][] = [
  ["email_enabled", "Email notifications", "Get updates by email."],
  ["push_enabled", "Push notifications", "Get alerts on your devices."],
  [
    "friend_request_enabled",
    "Friend requests",
    "When someone asks to connect with you.",
  ],
  [
    "expense_enabled",
    "New expenses",
    "When an expense is added to one of your groups.",
  ],
  ["settlement_enabled", "Payments", "When a payment is recorded with you."],
];

const JUMP: { id: string; label: string; icon: typeof UserOutlined }[] = [
  { id: "profile", label: "Profile", icon: UserOutlined },
  { id: "payments", label: "Payment details", icon: BankOutlined },
  { id: "notifications", label: "Notifications", icon: BellOutlined },
  { id: "security", label: "Security", icon: LockOutlined },
  { id: "wallet", label: "Wallet", icon: WalletOutlined },
  { id: "rates", label: "Exchange rates", icon: SwapOutlined },
  { id: "sessions", label: "Sessions", icon: SafetyCertificateOutlined },
  { id: "account", label: "Account data", icon: DownloadOutlined },
];

type Area =
  | "profile"
  | "payments"
  | "notifications"
  | "security"
  | "sessions"
  | "account"
  | "danger";

export default function Settings() {
  const confirm = useConfirm();
  const toast = useToast();
  const { user, refresh, signOut } = useSession();
  const router = useRouter();
  const cachedPrefs = readApiCache<Prefs>(
    "/api/v1/me/notification-preferences",
  );
  const cachedSessions = readApiCache<{ data: Session[] }>(
    "/api/v1/auth/sessions",
  );
  const cachedPayment = readApiCache<Payment>("/api/v1/me/payment-info");
  const { data, loading, failure, reload } = usePageData(
    async () => {
      const [prefs, sessions, payment] = await Promise.all([
        apiFetch<Prefs>("/api/v1/me/notification-preferences"),
        apiFetch<{ data: Session[] }>("/api/v1/auth/sessions"),
        apiFetch<Payment>("/api/v1/me/payment-info"),
      ]);
      return { prefs, sessions: sessions.data, payment };
    },
    [],
    "Unable to load settings.",
    {
      initial:
        cachedPrefs && cachedSessions && cachedPayment
          ? {
              prefs: cachedPrefs,
              sessions: cachedSessions.data,
              payment: cachedPayment,
            }
          : undefined,
    },
  );
  // Toggles answer at once; the server copy catches up on the next load.
  const [prefsOverride, setPrefsOverride] = useState<Prefs>();
  const prefs = prefsOverride ?? data?.prefs;
  // Refresh-token rotation leaves a revoked row per refresh; only live ones are useful here.
  const activeSessions = (data?.sessions ?? []).filter(
    (x) => !x.revoked_at && new Date(x.expires_at) > new Date(),
  );
  const [payment, setPayment] = useState<Payment>();
  const shownPayment = payment ?? data?.payment;

  // One error per area, shown beside the thing that failed.
  const [errors, setErrors] = useState<Partial<Record<Area, string>>>({});
  const [busy, setBusy] = useState<Area | "">("");
  const fail = useCallback(
    (area: Area, x: unknown, fallback: string) =>
      setErrors((e) => ({
        ...e,
        [area]: x instanceof Error ? x.message : fallback,
      })),
    [],
  );
  const clear = (area: Area) =>
    setErrors((e) => (e[area] ? { ...e, [area]: undefined } : e));
  const showSaved = useCallback(
    (message: string) => toast({ message }),
    [toast],
  );
  const showError = useCallback(
    (message: string) => toast({ message, tone: "negative" }),
    [toast],
  );

  const profile = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setBusy("profile");
    clear("profile");
    try {
      await apiFetch("/api/v1/me", {
        method: "PATCH",
        body: JSON.stringify({
          name: d.get("name"),
          email: d.get("email"),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });
      await refresh();
      toast({ message: "Profile saved." });
    } catch (x) {
      fail("profile", x, "Could not save profile.");
    } finally {
      setBusy("");
    }
  };
  const password = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const d = new FormData(form);
    setBusy("security");
    clear("security");
    try {
      await apiFetch("/api/v1/me/password", {
        method: "PATCH",
        body: JSON.stringify({
          current_password: user?.has_password ? d.get("current_password") : "",
          new_password: d.get("new_password"),
        }),
      });
      form.reset();
      await refresh();
      toast({
        message: user?.has_password
          ? "Password updated."
          : "Password set. You can now sign in with email and password too.",
      });
    } catch (x) {
      fail("security", x, "Could not update password.");
    } finally {
      setBusy("");
    }
  };
  const toggle = async (key: keyof Prefs) => {
    if (!prefs) return;
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefsOverride(next);
    clear("notifications");
    try {
      await apiFetch("/api/v1/me/notification-preferences", {
        method: "PATCH",
        body: JSON.stringify(next),
      });
    } catch (x) {
      fail("notifications", x, "Could not update notification preference.");
    }
  };
  const leave = async () => {
    await signOut();
    router.replace("/login");
  };
  const savePayment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const d = new FormData(event.currentTarget);
    setBusy("payments");
    clear("payments");
    try {
      const updated = await apiFetch<Payment>("/api/v1/me/payment-info", {
        method: "PUT",
        body: JSON.stringify({
          bank_name: d.get("bank_name"),
          payment_handle: d.get("payment_handle"),
          bank_qr_url: d.get("bank_qr_url"),
        }),
      });
      setPayment(updated);
      toast({ message: "Payment details saved." });
    } catch (x) {
      fail("payments", x, "Could not save payment details.");
    } finally {
      setBusy("");
    }
  };
  const revoke = async (id?: string) => {
    if (
      !(await confirm({
        title: id ? "Revoke this session?" : "Sign out every device?",
        description: id
          ? "This device will need to sign in again."
          : "Every active session, including this one, will be signed out.",
        confirmLabel: id ? "Revoke session" : "Sign out everywhere",
        danger: true,
      }))
    )
      return;
    clear("sessions");
    try {
      await apiFetch(
        id ? `/api/v1/auth/sessions/${id}` : "/api/v1/auth/sessions",
        { method: "DELETE" },
      );
      if (!id) {
        await leave();
        return;
      }
      await reload();
    } catch (x) {
      fail("sessions", x, "Could not revoke session.");
    }
  };
  const [downloading, setDownloading] = useState("");
  const download = async (option: ExportOption) => {
    setDownloading(option.key);
    clear("account");
    try {
      await apiDownload(option.path, option.filename);
      toast({ message: `${option.label} downloaded.` });
    } catch (x) {
      fail("account", x, "Could not prepare the download.");
    } finally {
      setDownloading("");
    }
  };
  const resendVerification = async () => {
    clear("account");
    try {
      await apiFetch("/api/v1/auth/resend-verification", {
        method: "POST",
        body: JSON.stringify({ email: user?.email }),
      });
      toast({ message: "Verification email sent." });
    } catch (x) {
      fail("account", x, "Could not resend the email.");
    }
  };
  const deleteAccount = async () => {
    if (
      !(await confirm({
        title: "Delete your account?",
        description:
          "Your identity will be anonymized and this cannot be undone.",
        confirmLabel: "Delete account",
        danger: true,
        requireText: "DELETE",
      }))
    )
      return;
    clear("danger");
    try {
      await apiFetch("/api/v1/me", { method: "DELETE" });
      await leave();
    } catch (x) {
      fail("danger", x, "Could not delete account.");
    }
  };

  const inline = (area: Area) =>
    errors[area] ? (
      <InlineError
        message={errors[area]}
        onDismiss={() => clear(area)}
        className={s.inline}
      />
    ) : null;
  // Server-backed sections show a skeleton until the first answer; if that
  // answer never came, one ErrorState stands in for them at the top and the
  // forms that only need the session (profile, password) stay usable.
  const unavailable = Boolean(failure && !data);
  const remote = (shape: "rows" | "form", content: () => ReactNode) =>
    unavailable ? null : loading ? (
      shape === "rows" ? (
        <Card flush>
          <SkeletonRows count={3} />
        </Card>
      ) : (
        <Card>
          <Stack gap={4}>
            <Skeleton height={44} />
            <Skeleton height={44} />
            <Skeleton width={180} height={44} />
          </Stack>
        </Card>
      )
    ) : (
      content()
    );

  return (
    <>
      <PageTitle title="Settings" />
      <PageHeader
        title="Settings"
        description="Profile, notifications, security, payment details, wallet and sessions."
      />
      <div className={s.layout}>
        <nav className={s.jump} aria-label="Settings sections">
          {JUMP.map(({ id, label, icon: Icon }) => (
            <Button
              key={id}
              variant="ghost"
              size="sm"
              href={`#${id}`}
              icon={<Icon />}
            >
              {label}
            </Button>
          ))}
        </nav>
        <div className={s.sections}>
          {unavailable && failure && (
            <Card>
              <ErrorState
                message={failure.message}
                retry={failure.kind === "retry" ? reload : undefined}
                back={
                  failure.kind === "missing"
                    ? { href: "/overview", label: "Back to Home" }
                    : undefined
                }
              />
            </Card>
          )}
          <Section
            id="profile"
            className={s.section}
            title="Profile"
            meta="The details people see in shared groups"
          >
            <Card>
              <div className={s.identity}>
                <Avatar name={user?.name ?? "You"} size={56} tone="brand" />
                <div>
                  <strong>{user?.name}</strong>
                  <p>{user?.email}</p>
                </div>
              </div>
              <form onSubmit={profile}>
                <Stack gap={4}>
                  <FieldRow>
                    <Field label="Name">
                      {(p) => (
                        <Input
                          {...p}
                          name="name"
                          defaultValue={user?.name}
                          autoComplete="name"
                        />
                      )}
                    </Field>
                    <Field label="Email">
                      {(p) => (
                        <Input
                          {...p}
                          name="email"
                          type="email"
                          defaultValue={user?.email}
                          autoComplete="email"
                        />
                      )}
                    </Field>
                  </FieldRow>
                  <FormActions
                    error={errors.profile}
                    primary={
                      <Button
                        variant="primary"
                        type="submit"
                        loading={busy === "profile"}
                      >
                        Save profile
                      </Button>
                    }
                  />
                </Stack>
              </form>
            </Card>
          </Section>

          <Section
            id="payments"
            className={s.section}
            title="Payment details"
            meta="Friends can view these when settling with you"
          >
            {remote("form", () =>
              shownPayment ? (
                <Card>
                  <form onSubmit={savePayment}>
                    <Stack gap={4}>
                      <FieldRow>
                        <Field label="Bank name">
                          {(p) => (
                            <Input
                              {...p}
                              name="bank_name"
                              defaultValue={shownPayment.bank_name}
                              placeholder="Your bank"
                            />
                          )}
                        </Field>
                        <Field label="Payment handle">
                          {(p) => (
                            <Input
                              {...p}
                              name="payment_handle"
                              defaultValue={shownPayment.payment_handle}
                              placeholder="Wallet, UPI, Venmo…"
                            />
                          )}
                        </Field>
                      </FieldRow>
                      <Field
                        label="Payment QR URL"
                        hint={
                          shownPayment.bank_qr_url ? (
                            <>
                              Friends open this image when they pay you.{" "}
                              <a
                                href={shownPayment.bank_qr_url}
                                target="_blank"
                                rel="noreferrer"
                              >
                                Open the current QR
                              </a>
                            </>
                          ) : (
                            "A link to an image of your payment QR code."
                          )
                        }
                      >
                        {(p) => (
                          <Input
                            {...p}
                            name="bank_qr_url"
                            type="url"
                            defaultValue={shownPayment.bank_qr_url}
                            placeholder="https://…"
                          />
                        )}
                      </Field>
                      <FormActions
                        error={errors.payments}
                        primary={
                          <Button
                            variant="primary"
                            type="submit"
                            icon={<BankOutlined />}
                            loading={busy === "payments"}
                          >
                            Save payment details
                          </Button>
                        }
                      />
                    </Stack>
                  </form>
                </Card>
              ) : null,
            )}
          </Section>

          <Section
            id="notifications"
            className={s.section}
            title="Notifications"
            meta="Choose which updates reach you"
          >
            {inline("notifications")}
            {remote("rows", () =>
              prefs ? (
                <Card flush>
                  <List aria-label="Notification preferences">
                    {PREF_ROWS.map(([key, label, hint]) => (
                      <li key={key} className={s.switchRow}>
                        <Switch
                          checked={prefs[key]}
                          onChange={() => void toggle(key)}
                          label={label}
                          description={hint}
                          data-testid={`pref-${key}`}
                        />
                      </li>
                    ))}
                  </List>
                </Card>
              ) : null,
            )}
          </Section>

          <Section
            id="security"
            className={s.section}
            title={user?.has_password ? "Change password" : "Set a password"}
            meta={
              user?.has_password
                ? "Use at least eight characters"
                : "Add email-and-password sign-in to your Google account"
            }
          >
            <Card>
              <form onSubmit={password}>
                <Stack gap={4}>
                  {user?.has_password && (
                    <Field label="Current password">
                      {(p) => (
                        <PasswordInput
                          {...p}
                          name="current_password"
                          required
                          autoComplete="current-password"
                        />
                      )}
                    </Field>
                  )}
                  <Field label="New password">
                    {(p) => (
                      <PasswordInput
                        {...p}
                        name="new_password"
                        minLength={8}
                        required
                        autoComplete="new-password"
                      />
                    )}
                  </Field>
                  <FormActions
                    error={errors.security}
                    primary={
                      <Button
                        variant="primary"
                        type="submit"
                        icon={<LockOutlined />}
                        loading={busy === "security"}
                      >
                        {user?.has_password
                          ? "Update password"
                          : "Set password"}
                      </Button>
                    }
                  />
                </Stack>
              </form>
            </Card>
          </Section>

          <WalletSettingsPanels onSaved={showSaved} onError={showError} />

          <Section
            id="sessions"
            className={s.section}
            title="Active sessions"
            meta={
              loading ? "Devices signed in" : `${activeSessions.length} active`
            }
          >
            {inline("sessions")}
            {remote("rows", () => (
              <Card flush>
                <List aria-label="Active sessions">
                  {activeSessions.map((x, index) => {
                    const device = deviceLabel(x.user_agent);
                    return (
                      <li key={x.id}>
                        <ListRow
                          leading={
                            <span className={s.device} aria-hidden>
                              {isMobileAgent(x.user_agent) ? (
                                <MobileOutlined />
                              ) : (
                                <DesktopOutlined />
                              )}
                            </span>
                          }
                          title={
                            <span title={x.user_agent || undefined}>
                              {device}
                            </span>
                          }
                          meta={[
                            displayIp(x.ip),
                            `Last used ${formatDate(x.last_used_at)}`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                          trailing={
                            <IconButton
                              label={`Revoke session ${index + 1} of ${activeSessions.length}: ${device}, last used ${formatDateTime(x.last_used_at)}`}
                              icon={<LogoutOutlined />}
                              onClick={() => void revoke(x.id)}
                            />
                          }
                        />
                      </li>
                    );
                  })}
                </List>
                <div className={s.rowActions}>
                  <Stack direction="row" gap={2} wrap>
                    <Button
                      icon={<LogoutOutlined />}
                      onClick={() => void leave()}
                    >
                      Sign out of this device
                    </Button>
                    <Button
                      variant="danger"
                      icon={<LogoutOutlined />}
                      onClick={() => void revoke()}
                    >
                      Sign out all devices
                    </Button>
                  </Stack>
                </div>
              </Card>
            ))}
          </Section>

          <Section
            id="account"
            className={s.section}
            title="Account data"
            meta="Verification and exports"
            action={
              user?.email_verified ? (
                <Badge tone="positive">
                  <CheckCircleOutlined aria-hidden /> Email verified
                </Badge>
              ) : (
                <Button
                  size="sm"
                  icon={<BellOutlined />}
                  onClick={() => void resendVerification()}
                >
                  Resend verification
                </Button>
              )
            }
          >
            {inline("account")}
            <Card flush>
              <List aria-label="Download your data">
                {EXPORTS.map((option) => (
                  <li key={option.key}>
                    <ListRow
                      leading={
                        <span className={s.device} aria-hidden>
                          <DownloadOutlined />
                        </span>
                      }
                      title={option.label}
                      meta={option.description}
                      trailing={
                        <Button
                          size="sm"
                          variant={option.primary ? "primary" : "secondary"}
                          icon={<DownloadOutlined />}
                          disabled={Boolean(downloading)}
                          loading={downloading === option.key}
                          aria-label={`Download ${option.label}`}
                          onClick={() => void download(option)}
                        >
                          {downloading === option.key
                            ? "Preparing…"
                            : "Download"}
                        </Button>
                      }
                    />
                  </li>
                ))}
              </List>
            </Card>
          </Section>

          <Section id="danger" className={s.section} title="Danger zone">
            {inline("danger")}
            <Card className={s.danger}>
              <div className={s.dangerRow}>
                <div>
                  <strong>Delete account</strong>
                  <p>
                    Your name and email are anonymized while financial records
                    remain consistent.
                  </p>
                </div>
                <Button
                  variant="danger"
                  icon={<DeleteOutlined />}
                  onClick={() => void deleteAccount()}
                >
                  Delete account
                </Button>
              </div>
            </Card>
          </Section>
        </div>
      </div>
    </>
  );
}
