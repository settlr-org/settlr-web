"use client";
import {
  CheckCircleOutlined,
  MailOutlined,
  SendOutlined,
} from "@ant-design/icons";
import { useRouter } from "next/navigation";
import { FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { ApiError, RegistrationResult, apiFetch } from "../lib/api";
import { GoogleSignInButton } from "./GoogleSignInButton";
import Link from "./HoverLink";
import { PasswordInput } from "./PasswordInput";
import { useSession } from "./SessionProvider";
import a from "./auth.module.css";
import { Button, Card, Checkbox, Field, FormActions, Input } from "./ui";

/**
 * The Auth template: brand on top, one centred card (max 440px), a quiet
 * link row below. Login, register, forgot, reset and verify all use it.
 */
export function AuthFrame({
  children,
  links,
}: {
  children: ReactNode;
  /** The quiet links under the card (register / forgot / back). */
  links?: ReactNode;
}) {
  return (
    <main className={a.page} id="main">
      <div className={a.column}>
        <Link href="/" className={a.brand} aria-label="Settlr home">
          <span className={a.mark} aria-hidden />
          <span>Settlr</span>
        </Link>
        <Card hero className={a.card}>
          {children}
        </Card>
        {links && <p className={a.links}>{links}</p>}
      </div>
    </main>
  );
}

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const { user, signIn, signInWithGoogle } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [registration, setRegistration] = useState<RegistrationResult>();
  const [unverifiedEmail, setUnverifiedEmail] = useState("");
  const [resent, setResent] = useState(false);
  const submitting = useRef(false);
  const requested =
    typeof window === "undefined"
      ? null
      : new URLSearchParams(location.search).get("next");
  const next =
    requested?.startsWith("/") && !requested.startsWith("//")
      ? requested
      : "/overview";
  useEffect(() => {
    if (user && !submitting.current) router.replace(next);
  }, [next, user, router]);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await signIn(mode, {
        name: String(data.get("name") || ""),
        email: String(data.get("email") || ""),
        password: String(data.get("password") || ""),
        remember: mode === "register" || data.get("remember") === "on",
      });
      if (mode === "register" && result) {
        setRegistration(result);
        return;
      }
      router.replace(next);
    } catch (x) {
      submitting.current = false;
      if (mode === "login" && x instanceof ApiError && x.status === 403)
        setUnverifiedEmail(String(data.get("email") || ""));
      setError(
        x instanceof Error
          ? x.message
          : "We could not authenticate this account.",
      );
    } finally {
      setBusy(false);
    }
  };
  const googleSignIn = async (idToken: string) => {
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      await signInWithGoogle(idToken);
      router.replace(next);
    } catch (x) {
      submitting.current = false;
      setError(
        x instanceof Error
          ? x.message
          : "Google sign-in could not be completed.",
      );
    } finally {
      setBusy(false);
    }
  };
  const resend = async (email: string) => {
    setBusy(true);
    setError("");
    try {
      await apiFetch(
        "/api/v1/auth/resend-verification",
        { method: "POST", body: JSON.stringify({ email }) },
        false,
      );
      setResent(true);
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not resend the email.");
    } finally {
      setBusy(false);
    }
  };

  if (registration)
    return (
      <AuthFrame
        links={
          <span>
            Already verified?{" "}
            <Link
              href={`/login?next=${encodeURIComponent(next)}`}
              className={a.link}
            >
              Sign in
            </Link>
          </span>
        }
      >
        <div className={a.status}>
          <span className={a.seal} aria-hidden>
            <MailOutlined />
          </span>
          <p className={a.eyebrow}>Check your inbox</p>
          <h1 className={a.title}>Verify your email</h1>
          <p className={a.lede}>
            We sent a verification link to <strong>{registration.email}</strong>
            . Your account stays inactive until you confirm that address.
          </p>
          {resent && (
            <p className={a.note} role="status">
              <CheckCircleOutlined aria-hidden /> A fresh verification link was
              sent.
            </p>
          )}
          <FormActions
            error={error}
            primary={
              registration.verification_token ? (
                <Button
                  variant="primary"
                  full
                  href={`/verify-email?token=${registration.verification_token}&next=${encodeURIComponent(next)}`}
                >
                  Verify in this browser
                </Button>
              ) : null
            }
            secondary={
              <Button
                full
                icon={<SendOutlined />}
                disabled={busy}
                onClick={() => void resend(registration.email)}
              >
                {busy ? "Sending…" : "Resend email"}
              </Button>
            }
          />
        </div>
      </AuthFrame>
    );

  return (
    <AuthFrame
      links={
        mode === "login" ? (
          <span>
            New to Settlr?{" "}
            <Link
              href={`/register?next=${encodeURIComponent(next)}`}
              className={a.link}
            >
              Create an account
            </Link>
          </span>
        ) : (
          <span>
            Already registered?{" "}
            <Link
              href={`/login?next=${encodeURIComponent(next)}`}
              className={a.link}
            >
              Sign in
            </Link>
          </span>
        )
      }
    >
      <p className={a.eyebrow}>
        {mode === "login" ? "Welcome back" : "Join Settlr"}
      </p>
      <h1 className={a.title}>
        {mode === "login" ? "Sign in to Settlr" : "Create your account"}
      </h1>
      <p className={a.lede}>
        {mode === "login"
          ? "Your groups and balances are waiting."
          : "Start a shared ledger in less than a minute."}
      </p>
      <form className={a.form} onSubmit={submit}>
        <GoogleSignInButton
          disabled={busy}
          onToken={(token) => void googleSignIn(token)}
          onError={setError}
        />
        {process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID && (
          <div className={a.divider} aria-hidden>
            <span>or continue with email</span>
          </div>
        )}
        {mode === "register" && (
          <Field label="Your name">
            {(p) => (
              <Input
                {...p}
                name="name"
                required
                autoComplete="name"
                placeholder="Alex Morgan"
              />
            )}
          </Field>
        )}
        <Field label="Email address">
          {(p) => (
            <Input
              {...p}
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
            />
          )}
        </Field>
        <Field label="Password">
          {(p) => (
            <PasswordInput
              {...p}
              name="password"
              minLength={8}
              required
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              placeholder="At least 8 characters"
            />
          )}
        </Field>
        {mode === "login" && (
          <div className={a.meta}>
            <Checkbox name="remember" label="Keep me signed in" />
            <Link href="/forgot-password" className={a.link}>
              Forgot password?
            </Link>
          </div>
        )}
        <FormActions
          error={error}
          primary={
            <Button
              variant="primary"
              type="submit"
              size="lg"
              full
              className="auth-submit"
              data-testid="auth-submit"
              loading={busy}
            >
              {busy
                ? "Please wait…"
                : mode === "login"
                  ? "Sign in"
                  : "Create account"}
            </Button>
          }
          secondary={
            unverifiedEmail ? (
              <Button
                full
                type="button"
                icon={<MailOutlined />}
                disabled={busy}
                onClick={() => void resend(unverifiedEmail)}
              >
                {resent
                  ? "Verification email sent"
                  : "Resend verification email"}
              </Button>
            ) : undefined
          }
        />
      </form>
    </AuthFrame>
  );
}
