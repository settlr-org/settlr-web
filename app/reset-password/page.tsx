"use client";
import { CheckCircleOutlined } from "@ant-design/icons";
import { FormEvent, useEffect, useState } from "react";
import { AuthFrame } from "../../components/AuthForm";
import Link from "../../components/HoverLink";
import { PasswordInput } from "../../components/PasswordInput";
import a from "../../components/auth.module.css";
import { Button, Field, FormActions, Input } from "../../components/ui";
import { apiFetch } from "../../lib/api";

export default function ResetPassword() {
  const [token, setToken] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(
    () => setToken(new URLSearchParams(location.search).get("token") || ""),
    [],
  );
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await apiFetch(
        "/api/v1/auth/reset-password",
        {
          method: "POST",
          body: JSON.stringify({
            token: token || d.get("token"),
            new_password: d.get("password"),
          }),
        },
        false,
      );
      setDone(true);
    } catch (x) {
      setError(x instanceof Error ? x.message : "Could not reset password.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthFrame
      links={
        done ? undefined : (
          <Link href="/login" className={a.link}>
            Back to sign in
          </Link>
        )
      }
    >
      {done ? (
        <div className={a.status} role="status">
          <span className={`${a.seal} ${a.sealPositive}`} aria-hidden>
            <CheckCircleOutlined />
          </span>
          <p className={a.eyebrow}>Account recovery</p>
          <h1 className={a.title}>Password changed</h1>
          <p className={a.lede}>
            Your password has been updated and previous sessions were revoked.
          </p>
          <Button
            variant="primary"
            full
            href="/login"
            className="auth-submit"
            data-testid="auth-submit"
          >
            Return to sign in
          </Button>
        </div>
      ) : (
        <>
          <p className={a.eyebrow}>Account recovery</p>
          <h1 className={a.title}>Choose a new password</h1>
          <p className={a.lede}>Use at least eight characters.</p>
          <form className={a.form} onSubmit={submit}>
            {!token && (
              <Field
                label="Reset token"
                hint="Paste the token from your reset email."
              >
                {(p) => <Input {...p} name="token" required />}
              </Field>
            )}
            <Field label="New password">
              {(p) => (
                <PasswordInput
                  {...p}
                  name="password"
                  minLength={8}
                  required
                  autoComplete="new-password"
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
                  Update password
                </Button>
              }
            />
          </form>
        </>
      )}
    </AuthFrame>
  );
}
