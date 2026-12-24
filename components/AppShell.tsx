"use client";
import {
  createContext,
  Fragment,
  ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
} from "react";
import Link from "./HoverLink";
import { usePathname, useRouter } from "next/navigation";
import {
  BellOutlined,
  HomeOutlined,
  LogoutOutlined,
  MoonOutlined,
  PlusOutlined,
  SettingOutlined,
  SearchOutlined,
  SunOutlined,
  TeamOutlined,
  UnorderedListOutlined,
  MailOutlined,
  UserOutlined,
  WalletOutlined,
} from "@ant-design/icons";
import { Brand } from "./Brand";
import { ConfirmationProvider } from "./UI";
import { useSession } from "./SessionProvider";
import { initials } from "../lib/types";
type NavChild = { href: string; label: string; match: string[] };
const navigation: {
  href: string;
  label: string;
  icon: ReactNode;
  children?: NavChild[];
}[] = [
  { href: "/overview", label: "Home", icon: <HomeOutlined /> },
  // Personal folded into Wallet; /personal stays reachable by URL only (old app versions).
  {
    href: "/wallet",
    label: "Wallet",
    icon: <WalletOutlined />,
    children: [
      {
        href: "/wallet/budgets",
        label: "Budgets & planned",
        match: ["/wallet/budgets", "/wallet/planned"],
      },
      { href: "/wallet/loans", label: "Loans", match: ["/wallet/loans"] },
      { href: "/wallet/reports", label: "Reports", match: ["/wallet/reports"] },
    ],
  },
  { href: "/groups", label: "Groups", icon: <TeamOutlined /> },
  { href: "/friends", label: "Friends", icon: <UserOutlined /> },
  { href: "/activity", label: "Activity", icon: <UnorderedListOutlined /> },
  { href: "/invites", label: "Invites", icon: <MailOutlined /> },
];
type ShellConfig = {
  title: string;
  eyebrow: string;
  description: string;
  actions?: ReactNode;
};
const ShellContext = createContext<((config: ShellConfig) => void) | undefined>(
  undefined,
);

export function AppShell({
  title,
  eyebrow = "SETTLR WORKSPACE",
  description,
  children,
  actions,
}: {
  title: string;
  eyebrow?: string;
  description: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  const configure = useContext(ShellContext);
  useLayoutEffect(() => {
    configure?.({ title, eyebrow, description, actions });
  }, [configure, title, eyebrow, description, actions]);
  return <Fragment>{children}</Fragment>;
}

const workspacePrefixes = [
  "/overview",
  "/groups",
  "/friends",
  "/personal",
  "/wallet",
  "/activity",
  "/notifications",
  "/settings",
  "/search",
  "/invites",
  "/invite",
  "/expenses",
];

export function WorkspaceLayout({ children }: { children: ReactNode }) {
  const { user, loading, signOut, sessionError, retrySession } = useSession();
  const router = useRouter();
  const path = usePathname();
  const [config, setConfig] = useState<ShellConfig>({
    title: "Workspace",
    eyebrow: "SETTLR",
    description: "Shared money, made clear.",
  });
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const fetchUnread = async () => {
      try {
        const { apiFetch } = await import("../lib/api");
        const data = await apiFetch<{ unread_count: number }>(
          "/api/v1/notifications?limit=1",
        );
        if (!cancelled) setUnread(data.unread_count ?? 0);
      } catch {}
    };
    void fetchUnread();
    const id = setInterval(fetchUnread, 30000);
    const onFocus = () => void fetchUnread();
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [user, path]);
  const workspace = workspacePrefixes.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );
  useEffect(() => {
    // A failed session check (5xx, offline) is not a sign-out: stay put and
    // offer a retry instead of bouncing to the login page.
    if (workspace && !loading && !user && !sessionError)
      router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [workspace, loading, user, sessionError, router, path]);
  const toggleTheme = () => {
    const next =
      document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("settlr_theme", next);
  };
  useEffect(() => {
    if (!workspace || !user) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping = Boolean(
        target?.closest("input, textarea, select, [contenteditable='true']"),
      );
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        router.push("/search");
        return;
      }
      if (
        !isTyping &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        event.key.toLowerCase() === "c"
      ) {
        event.preventDefault();
        router.push("/overview?add=1");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router, user, workspace]);
  if (!workspace) return children;
  if (!loading && !user && sessionError)
    return (
      <main className="status-page" id="main">
        <Brand />
        <p className="eyebrow">CAN&apos;T REACH SETTLR</p>
        <h1>We couldn&apos;t open your ledger</h1>
        <p className="status-copy" role="alert">
          {sessionError} You&apos;re still signed in.
        </p>
        <div className="button-row">
          <button
            className="button primary"
            type="button"
            onClick={() => void retrySession()}
          >
            Try again
          </button>
          <button
            className="button"
            type="button"
            onClick={() => {
              void signOut()
                .catch(() => undefined)
                .finally(() => router.replace("/login"));
            }}
          >
            Sign out
          </button>
        </div>
      </main>
    );
  if (loading || !user)
    return (
      <div className="route-loading">
        <span />
        <p>Opening your ledger…</p>
      </div>
    );
  const leave = async () => {
    await signOut();
    router.replace("/login");
  };
  return (
    <ConfirmationProvider>
      <div className="app-shell">
        <a className="skip-link" href="#main">
          Skip to main content
        </a>
        <aside className="sidebar">
          <Brand />
          <p className="brand-tagline">Shared money, made clear.</p>
          <nav aria-label="Primary navigation">
            {navigation.map((item) => {
              const under = (prefix: string) =>
                path === prefix || path.startsWith(`${prefix}/`);
              const child = item.children?.find((c) => c.match.some(under));
              const active =
                !child &&
                (path.startsWith(item.href) ||
                  (item.href === "/wallet" && path.startsWith("/personal")));
              return (
                <Fragment key={item.href}>
                  <Link
                    href={item.href}
                    className={active ? "nav-item active" : "nav-item"}
                    aria-current={path === item.href ? "page" : undefined}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                  {item.children?.map((c) => (
                    <Link
                      key={c.href}
                      href={c.href}
                      className={
                        c === child
                          ? "nav-item nav-sub active"
                          : "nav-item nav-sub"
                      }
                      aria-current={c === child ? "page" : undefined}
                    >
                      <span>{c.label}</span>
                    </Link>
                  ))}
                </Fragment>
              );
            })}
          </nav>
          <div className="sidebar-secondary">
            <Link
              href="/search"
              className={path === "/search" ? "nav-item active" : "nav-item"}
            >
              <SearchOutlined />
              <span>Search</span>
            </Link>
            <Link
              href="/notifications"
              className={
                path === "/notifications" ? "nav-item active" : "nav-item"
              }
              style={{ position: "relative" }}
            >
              <BellOutlined />
              <span>Notifications</span>
              {unread > 0 && <span className="notification-dot" aria-hidden />}
            </Link>
            <Link
              href="/settings"
              className={path === "/settings" ? "nav-item active" : "nav-item"}
            >
              <SettingOutlined />
              <span>Settings</span>
            </Link>
          </div>
          <button className="profile" onClick={() => router.push("/settings")}>
            <span className="avatar">{initials(user.name)}</span>
            <span>
              <strong>{user.name}</strong>
              <small>{user.email}</small>
            </span>
            <SettingOutlined />
          </button>
        </aside>
        <main className="content" id="main" tabIndex={-1}>
          <header className="topbar">
            <div className="page-heading">
              <p className="eyebrow">{config.eyebrow}</p>
              <h1 title={config.title}>{config.title}</h1>
              <p className="subtitle">{config.description}</p>
            </div>
            <div className="top-actions">
              <Link
                className="icon-button top-search"
                href="/search"
                aria-label="Search workspace"
                title="Search workspace (Ctrl K)"
              >
                <SearchOutlined />
              </Link>
              <Link
                className={`icon-button${unread > 0 ? " has-unread" : ""}`}
                href="/notifications"
                aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ""}`}
                style={{ position: "relative" }}
              >
                <BellOutlined />
                {unread > 0 && (
                  <span className="notification-dot" aria-hidden />
                )}
              </Link>
              <button
                className="icon-button"
                onClick={toggleTheme}
                aria-label="Switch theme"
              >
                <MoonOutlined className="theme-icon theme-icon-light" />
                <SunOutlined className="theme-icon theme-icon-dark" />
              </button>
              {config.actions ?? (
                <button
                  className="button primary default-add"
                  onClick={() => router.push("/overview?add=1")}
                >
                  <PlusOutlined /> Add transaction
                </button>
              )}
              <button
                className="icon-button desktop-logout"
                onClick={leave}
                aria-label="Sign out"
              >
                <LogoutOutlined />
              </button>
            </div>
          </header>
          <ShellContext.Provider value={setConfig}>
            {children}
          </ShellContext.Provider>
        </main>
        <nav className="mobile-nav" aria-label="Mobile navigation">
          <Link
            className={path === "/overview" ? "nav-item active" : "nav-item"}
            href="/overview"
          >
            <HomeOutlined />
            <span>Home</span>
          </Link>
          <Link
            className={
              path.startsWith("/groups") ? "nav-item active" : "nav-item"
            }
            href="/groups"
          >
            <TeamOutlined />
            <span>Groups</span>
          </Link>
          <Link
            className={path === "/friends" ? "nav-item active" : "nav-item"}
            href="/friends"
          >
            <UserOutlined />
            <span>Friends</span>
          </Link>
          <button
            className="mobile-add"
            type="button"
            onClick={() => router.push("/overview?add=1")}
            aria-label="Add transaction"
          >
            <PlusOutlined />
          </button>
          <Link
            className={
              path.startsWith("/wallet") || path === "/personal"
                ? "nav-item active"
                : "nav-item"
            }
            href="/wallet"
          >
            <WalletOutlined />
            <span>Wallet</span>
          </Link>
          <Link
            className={path === "/activity" ? "nav-item active" : "nav-item"}
            href="/activity"
          >
            <UnorderedListOutlined />
            <span>Activity</span>
          </Link>
          <Link
            className={path === "/settings" ? "nav-item active" : "nav-item"}
            href="/settings"
          >
            <SettingOutlined />
            <span>Settings</span>
          </Link>
        </nav>
      </div>
    </ConfirmationProvider>
  );
}
