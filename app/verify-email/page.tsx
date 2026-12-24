"use client";
import { CheckCircleOutlined, MailOutlined } from "@ant-design/icons";
import { useEffect, useRef, useState } from "react";
import { AuthFrame } from "../../components/AuthForm";
import a from "../../components/auth.module.css";
import { Button } from "../../components/ui";
import { apiFetch } from "../../lib/api";

export default function VerifyEmail() {
  const [state, setState] = useState<"loading" | "done" | "error">("loading");
  const [message, setMessage] = useState("Verifying your email address…");
  const hasVerified = useRef(false);
  const next =
    typeof window === "undefined"
      ? null
      : new URLSearchParams(location.search).get("next");
  const loginHref =
    next?.startsWith("/") && !next.startsWith("//")
      ? `/login?next=${encodeURIComponent(next)}`
      : "/login";
  useEffect(() => {
    if (hasVerified.current) return;
    hasVerified.current = true;
    const token = new URLSearchParams(location.search).get("token");
    if (!token) {
      setState("error");
      setMessage("This verification link is missing its token.");
      return;
    }
    apiFetch(
      "/api/v1/auth/verify-email",
      { method: "POST", body: JSON.stringify({ token }) },
      false,
    )
      .then(() => {
        setState("done");
        setMessage("Your email address is verified.");
      })
      .catch((e) => {
        setState("error");
        setMessage(
          e instanceof Error
            ? e.message
            : "This verification link is invalid or expired.",
        );
      });
  }, []);
  const sealTone =
    state === "done" ? a.sealPositive : state === "error" ? a.sealNegative : "";
  return (
    <AuthFrame>
      <div
        className={a.status}
        role="status"
        aria-busy={state === "loading" || undefined}
      >
        <span className={`${a.seal} ${sealTone}`} aria-hidden>
          {state === "done" ? <CheckCircleOutlined /> : <MailOutlined />}
        </span>
        <p className={a.eyebrow}>Email verification</p>
        <h1 className={a.title}>
          {state === "loading"
            ? "One moment"
            : state === "done"
              ? "You’re verified"
              : "We could not verify this link"}
        </h1>
        <p className={a.lede}>{message}</p>
        <Button
          variant="primary"
          full
          size="lg"
          href={loginHref}
          className="auth-submit"
          data-testid="auth-submit"
        >
          {state === "done" ? "Sign in" : "Back to sign in"}
        </Button>
      </div>
    </AuthFrame>
  );
}
