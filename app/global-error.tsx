"use client";
import "./theme.generated.css";
import "../components/ui/tokens.css";
import "./globals.css";
import { Button } from "../components/ui";
import { StatusPage } from "../components/StatusPage";

// Replaces the root layout when it fails, so it brings its own <html>/<body>.
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <StatusPage
          eyebrow="Something went wrong"
          title="Settlr hit a problem"
          text="Your data is safe. Reload to try again."
          actions={
            <Button variant="primary" onClick={() => retry()}>
              Try again
            </Button>
          }
        />
      </body>
    </html>
  );
}
