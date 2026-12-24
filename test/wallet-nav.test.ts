import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) =>
  fs.readFileSync(path.join(process.cwd(), p), "utf8");
const shell = read("components/shell/AppShell.tsx");

describe("wallet navigation", () => {
  const nav = shell.slice(
    shell.indexOf("const primary"),
    shell.indexOf("const workspacePrefixes"),
  );

  it("orders the rail Home, Groups, Friends, Wallet, Activity", () => {
    const order = [
      "/overview",
      "/groups",
      "/friends",
      "/wallet",
      "/activity",
    ].map((href) => nav.indexOf(`href: "${href}"`));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("keeps the wallet's own pages inside the wallet, not in the rail", () => {
    expect(nav).not.toContain('href: "/wallet/budgets"');
    expect(nav).not.toContain('href: "/wallet/loans"');
    expect(nav).not.toContain('href: "/wallet/reports"');
    const wallet = read("app/wallet/page.tsx");
    expect(wallet).toContain('href="/wallet/reports"');
    expect(wallet).toContain('href="/wallet/budgets"');
    expect(wallet).toContain('href="/wallet/loans"');
  });

  it("guards /wallet routes; /personal stays reachable by URL but is no longer advertised", () => {
    expect(nav).toContain('"/wallet"');
    expect(nav).toContain('"/personal"');
    const wallet = read("app/wallet/page.tsx");
    expect(wallet).not.toContain('href="/personal"');
    expect(wallet).not.toContain("Personal stats");
  });

  it("every wallet page referenced in links exists", () => {
    for (const route of [
      "app/wallet/page.tsx",
      "app/wallet/reports/page.tsx",
      "app/wallet/accounts/[id]/page.tsx",
      "app/wallet/categories/page.tsx",
      "app/wallet/categories/[id]/page.tsx",
      "app/wallet/tags/page.tsx",
      "app/wallet/budgets/page.tsx",
      "app/wallet/planned/page.tsx",
      "app/wallet/loans/page.tsx",
      "app/wallet/loans/[id]/page.tsx",
    ])
      expect(fs.existsSync(path.join(process.cwd(), route))).toBe(true);
  });

  it("uses one name per concept", () => {
    expect(shell).toContain('label: "Home"');
    expect(shell).not.toContain('label: "Overview"');
    expect(read("app/overview/layout.tsx")).toContain('title: "Home"');
    expect(read("app/groups/[id]/page.tsx")).toContain("Add expense");
    expect(read("components/wallet/LedgerTable.tsx")).not.toContain(
      '"Settlement"',
    );
  });
});
