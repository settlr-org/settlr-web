"use client";
import { useEffect } from "react";
import { Button } from "../components/ui";
import { StatusPage } from "../components/StatusPage";

export default function ErrorBoundary({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <StatusPage
      eyebrow="Something went wrong"
      title="This page hit a problem"
      text="Your data is safe. Try again, or head back to Home."
      actions={
        <>
          <Button variant="primary" onClick={() => retry()}>
            Try again
          </Button>
          <Button href="/overview">Go to Home</Button>
        </>
      }
    />
  );
}
