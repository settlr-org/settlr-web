"use client";

import {
  CheckCircleOutlined,
  TeamOutlined,
  WalletOutlined,
} from "@ant-design/icons";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import Link from "../components/HoverLink";
import { useSession } from "../components/SessionProvider";
import a from "../components/auth.module.css";
import { Button, Card, Grid } from "../components/ui";
import s from "./page.module.css";

const promises = [
  {
    icon: <TeamOutlined />,
    title: "Groups",
    text: "One ledger per trip, home or dinner. Everyone sees who paid for what and who owes whom.",
  },
  {
    icon: <WalletOutlined />,
    title: "Wallet",
    text: "Your own accounts, budgets and planned payments sit beside the shared ledgers, in any currency.",
  },
  {
    icon: <CheckCircleOutlined />,
    title: "Settle up",
    text: "Exact-cent splits and the fewest payments to clear the board. Record one and the balances follow.",
  },
];

export default function Landing() {
  const { user, loading } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (user) router.replace("/overview");
  }, [router, user]);

  if (loading || user) {
    return (
      <main className={s.redirect} aria-busy="true" role="status">
        <span className={a.mark} aria-hidden />
        <p>Opening your workspace…</p>
      </main>
    );
  }

  return (
    <main className={s.page} id="main">
      <header className={s.bar}>
        <Link href="/" className={a.brand} aria-label="Settlr home">
          <span className={a.mark} aria-hidden />
          <span>Settlr</span>
        </Link>
        <Button variant="ghost" href="/login">
          Sign in
        </Button>
      </header>
      <section className={s.hero} aria-labelledby="landing-headline">
        <p className={s.eyebrow}>Shared money without the awkwardness</p>
        <h1 className={s.headline} id="landing-headline">
          Shared money, <em>settled clearly.</em>
        </h1>
        <p className={s.lede}>
          Track group expenses, see exactly who owes whom, and settle up without
          spreadsheets or uncomfortable reminders.
        </p>
        <div className={s.actions}>
          <Button variant="primary" size="lg" href="/register">
            Create account
          </Button>
          <Button size="lg" href="/login">
            Sign in
          </Button>
        </div>
      </section>
      <section className={s.promises} aria-label="What Settlr does">
        <Grid min="240px" gap={4}>
          {promises.map((promise) => (
            <Card key={promise.title} className={s.promise}>
              <span className={s.glyph} aria-hidden>
                {promise.icon}
              </span>
              <h2>{promise.title}</h2>
              <p>{promise.text}</p>
            </Card>
          ))}
        </Grid>
      </section>
      <footer className={s.footer}>
        <span>Settlr</span>
        <span aria-hidden>·</span>
        <span>A calm place to keep shared spending balanced.</span>
      </footer>
    </main>
  );
}
