"use client";
import { usePathname, useRouter } from "next/navigation";
import { Tabs } from "../ui";

const TABS = [
  { id: "budgets", label: "Budgets", href: "/wallet/budgets" },
  { id: "planned", label: "Planned", href: "/wallet/planned" },
  { id: "loans", label: "Loans", href: "/wallet/loans" },
] as const;
type PlanTab = (typeof TABS)[number]["id"];

/** Budgets / Planned / Loans switcher shown in the header of the planning pages. */
export function PlanTabs({ className }: { className?: string }) {
  const path = usePathname();
  const router = useRouter();
  const current: PlanTab =
    TABS.find((tab) => path === tab.href || path.startsWith(`${tab.href}/`))
      ?.id ?? "budgets";
  return (
    <Tabs<PlanTab>
      label="Planning"
      className={className}
      tabs={TABS.map(({ id, label }) => ({ id, label }))}
      value={current}
      onChange={(id) => {
        const tab = TABS.find((t) => t.id === id);
        if (tab && tab.id !== current) router.push(tab.href);
      }}
    />
  );
}
