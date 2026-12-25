"use client";
import { CheckCircleOutlined } from "@ant-design/icons";
import { FormEvent, useState } from "react";
import { AuthFrame } from "../../components/AuthForm";
import Link from "../../components/HoverLink";
import a from "../../components/auth.module.css";
import { Button, Field, FormActions, Input } from "../../components/ui";
import { apiFetch } from "../../lib/api";

export default function Forgot() {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await apiFetch(
        "/api/v1/auth/forgot-password",
        { method: "POST", body: JSON.stringify({ email: data.get("email") }) },
        false,
      );
      setSent(true);
    } catch (x) {
      setError(
        x instanceof Error ? x.message : "Unable to send reset instructions.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthFrame
      links={
        <Link href="/login" className={a.link}>
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <div className={a.status} role="status">
          <span className={`${a.seal} ${a.sealPositive}`} aria-hidden>
            <CheckCircleOutlined />
          </span>
          <p className={a.eyebrow}>Account recovery</p>
          <h1 className={a.title}>Check your inbox</h1>
          <p className={a.lede}>
            If that address belongs to an account, we sent password reset
            instructions.
          </p>
          <Button variant="primary" full href="/login">
            Return to sign in
          </Button>
        </div>
      ) : (
        <>
          <p className={a.eyebrow}>Account recovery</p>
          <h1 className={a.title}>Reset your password</h1>
          <p className={a.lede}>Enter the email address you use for Settlr.</p>
          <form className={a.form} onSubmit={submit}>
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
                  Send reset link
                </Button>
              }
            />
          </form>
        </>
      )}
    </AuthFrame>
  );
}
