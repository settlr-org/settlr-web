import { Button } from "../components/ui";
import { StatusPage } from "../components/StatusPage";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <StatusPage
      eyebrow="Error 404"
      title="We couldn't find that page"
      text="The link may be out of date, or the page may have moved."
      actions={
        <>
          <Button variant="primary" href="/overview">
            Go to Home
          </Button>
          <Button href="/">Back to the start</Button>
        </>
      }
    />
  );
}
