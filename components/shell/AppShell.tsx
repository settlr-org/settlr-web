"use client";
import {
  BellOutlined,
  HomeOutlined,
  LogoutOutlined,
  MailOutlined,
  MoonOutlined,
  PlusOutlined,
  SearchOutlined,
  SettingOutlined,
  SunOutlined,
  TeamOutlined,
  UnorderedListOutlined,
  UserOutlined,
  WalletOutlined,
  EllipsisOutlined,
} from "@ant-design/icons";
import { usePathname, useRouter } from "next/navigation";
import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from "react";
import HoverLink from "../HoverLink";
import { useSession } from "../SessionProvider";
import {
  Avatar,
  Button,
  ConfirmProvider,
  IconButton,
  Menu,
  ToastProvider,
  UiProvider,
} from "../ui";
import { reloadsInFlight, subscribeReloads } from "../../lib/inflight";
import s from "./AppShell.module.css";

const primary = [
  {
    href: "/overview",
    label: "Home",
    icon: <HomeOutlined />,
    match: ["/overview"],
  },
  {
    href: "/groups",
    label: "Groups",
    icon: <TeamOutlined />,
    match: ["/groups", "/expenses"],
  },
  {
    href: "/friends",
    label: "Friends",
    icon: <UserOutlined />,
    match: ["/friends"],
  },
  {
    href: "/wallet",
    label: "Wallet",
    icon: <WalletOutlined />,
    match: ["/wallet", "/personal"],
  },
  {
    href: "/activity",
    label: "Activity",
    icon: <UnorderedListOutlined />,
    match: ["/activity"],
  },
];
const secondary = [
  {
    href: "/invites",
    label: "Invites",
    icon: <MailOutlined />,
    match: ["/invites"],
  },
  {
    href: "/notifications",
    label: "Notifications",
    icon: <BellOutlined />,
    match: ["/notifications"],
  },
  {
    href: "/settings",
    label: "Settings",
    icon: <SettingOutlined />,
    match: ["/settings"],
  },
];
const workspacePrefixes = [
  ...primary.flatMap((item) => item.match),
  ...secondary.flatMap((item) => item.match),
  "/search",
  "/invite",
];

type ShellConfig = { title: string };
const ShellContext = createContext<((config: ShellConfig) => void) | undefined>(
  undefined,
);

/**
 * Tells the shell the page's title for the top bar. Pages render their own
 * PageHeader; this only keeps the sticky bar in step.
 */
export function PageTitle({ title }: { title: string }) {
  const configure = useContext(ShellContext);
  useLayoutEffect(() => {
    configure?.({ title });
  }, [configure, title]);
  return null;
}

/** Kept for pages not yet rebuilt: the old header props become a title. */
export function AppShell({
  title,
  children,
}: {
  title: string;
  eyebrow?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <PageTitle title={title} />
      {children}
    </>
  );
}

const under = (path: string, prefixes: string[]) =>
  prefixes.some((p) => path === p || path.startsWith(`${p}/`));

function useTheme() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    setTheme(
      document.documentElement.dataset.theme === "dark" ? "dark" : "light",
    );
  }, []);
  const toggle = useCallback(() => {
    const next =
      document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("settlr_theme", next);
    setTheme(next);
  }, []);
  return { theme, toggle };
}

function useUnread(enabled: boolean, path: string) {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const fetchUnread = async () => {
      try {
        const { apiFetch } = await import("../../lib/api");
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
  }, [enabled, path]);
  return unread;
}

/** The quiet bar under the top bar while a page reloads data it already shows. */
function ReloadBar() {
  const busy = useSyncExternalStore(
    subscribeReloads,
    () => reloadsInFlight() > 0,
    () => false,
  );
  return (
    <div
      className={busy ? `${s.reloadBar} ${s.reloadBarOn}` : s.reloadBar}
      role="progressbar"
      aria-label="Refreshing"
      aria-hidden={!busy}
      data-testid="reload-bar"
    />
  );
}

export function WorkspaceLayout({ children }: { children: ReactNode }) {
  const { user, loading, signOut, sessionError, retrySession } = useSession();
  const router = useRouter();
  const path = usePathname();
  const [config, setConfig] = useState<ShellConfig>({ title: "Settlr" });
  const workspace = under(path, workspacePrefixes);
  const unread = useUnread(Boolean(user) && workspace, path);
  const { theme, toggle } = useTheme();

  useEffect(() => {
    // A failed session check (5xx, offline) is not a sign-out: stay put and
    // offer a retry instead of bouncing to the login page.
    if (workspace && !loading && !user && !sessionError)
      router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [workspace, loading, user, sessionError, router, path]);

  useEffect(() => {
    if (!workspace || !user) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = Boolean(
        target?.closest("input, textarea, select, [contenteditable='true']"),
      );
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        router.push("/search");
        return;
      }
      if (
        !typing &&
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

  const providers = (node: ReactNode) => (
    <UiProvider link={HoverLink}>
      <ConfirmProvider>
        {/* The old provider stays until every page uses useConfirm. */}
        <ToastProvider>{node}</ToastProvider>
      </ConfirmProvider>
    </UiProvider>
  );

  if (!workspace) return providers(children);
  if (!loading && !user && sessionError)
    return providers(
      <main className={s.status} id="main">
        <span className={s.brandMark} aria-hidden />
        <h1 className={s.statusTitle}>We couldn&apos;t open your ledger</h1>
        <p role="alert">{sessionError} You&apos;re still signed in.</p>
        <div style={{ display: "flex", gap: 8 }}>
          <Button variant="primary" onClick={() => void retrySession()}>
            Try again
          </Button>
          <Button
            onClick={() => {
              void signOut()
                .catch(() => undefined)
                .finally(() => router.replace("/login"));
            }}
          >
            Sign out
          </Button>
        </div>
      </main>,
    );
  if (loading || !user)
    return (
      <div className={s.status} role="status" aria-label="Opening your ledger">
        <span className={s.loadingBar} />
        <span className={s.brandMark} aria-hidden />
      </div>
    );

  const leave = async () => {
    await signOut();
    router.replace("/login");
  };
  const navLink = (item: (typeof primary)[number], cls: string) => {
    const active = under(path, item.match);
    return (
      <HoverLink
        key={item.href}
        href={item.href}
        className={cls}
        title={item.label}
        aria-current={active ? "page" : undefined}
        data-testid={`nav-${item.label.toLowerCase()}`}
      >
        {item.icon}
        <span className={s.navLabel}>{item.label}</span>
        {item.href === "/notifications" && unread > 0 && (
          <span className={s.navDot} aria-label={`${unread} unread`} />
        )}
      </HoverLink>
    );
  };

  return providers(
    <ShellContext.Provider value={setConfig}>
      <div className={s.shell}>
        <a className={s.skip} href="#main">
          Skip to main content
        </a>
        <aside className={s.rail}>
          <HoverLink
            href="/overview"
            className={s.brand}
            aria-label="Settlr home"
          >
            <span className={s.brandMark} aria-hidden />
            <span>Settlr</span>
          </HoverLink>
          <nav className={s.nav} aria-label="Primary">
            {primary.map((item) => navLink(item, s.navItem))}
          </nav>
          <hr className={s.railDivider} />
          <nav className={s.nav} aria-label="Account">
            {secondary.map((item) => navLink(item, s.navItem))}
          </nav>
          <span className={s.railSpacer} />
          <Button
            variant="primary"
            full
            icon={<PlusOutlined />}
            href="/overview?add=1"
            className={s.railCta}
            aria-label="Add"
          >
            <span className={s.railCtaLabel}>Add</span>
          </Button>
        </aside>
        <div className={s.content}>
          <header className={s.topbar}>
            <h2 className={s.topTitle}>{config.title}</h2>
            <div className={s.topActions}>
              <HoverLink
                href="/search"
                className={s.topSearch}
                aria-label="Search (Ctrl K)"
              >
                <SearchOutlined />
                <span className={s.topSearchLabel}>Search</span>
                <kbd>Ctrl K</kbd>
              </HoverLink>
              <IconButton
                label={
                  theme === "dark"
                    ? "Switch to light mode"
                    : "Switch to dark mode"
                }
                icon={theme === "dark" ? <SunOutlined /> : <MoonOutlined />}
                onClick={toggle}
              />
              <IconButton
                label={
                  unread ? `Notifications, ${unread} unread` : "Notifications"
                }
                icon={<BellOutlined />}
                href="/notifications"
              />
              <Menu
                label="Account"
                items={[
                  {
                    label: user.email,
                    onSelect: () => router.push("/settings"),
                  },
                  {
                    label: "Settings",
                    icon: <SettingOutlined />,
                    href: "/settings",
                  },
                  "separator",
                  {
                    label: "Sign out",
                    icon: <LogoutOutlined />,
                    onSelect: () => void leave(),
                    danger: true,
                  },
                ]}
                trigger={({ open: _open, ...props }) => (
                  <button
                    type="button"
                    className={s.avatarButton}
                    aria-label={`Account: ${user.name}`}
                    {...props}
                  >
                    <Avatar name={user.name} size={36} tone="brand" />
                  </button>
                )}
              />
            </div>
            <ReloadBar />
          </header>
          <main className={s.main} id="main" tabIndex={-1}>
            {children}
          </main>
        </div>
        <nav className={s.bottomNav} aria-label="Primary">
          {navLink(primary[0], s.bottomItem)}
          {navLink(primary[1], s.bottomItem)}
          <button
            type="button"
            className={s.bottomAdd}
            aria-label="Add"
            onClick={() => router.push("/overview?add=1")}
          >
            <PlusOutlined />
          </button>
          {navLink(primary[3], s.bottomItem)}
          <Menu
            label="More"
            align="right"
            items={[
              { label: "Friends", icon: <UserOutlined />, href: "/friends" },
              {
                label: "Activity",
                icon: <UnorderedListOutlined />,
                href: "/activity",
              },
              { label: "Invites", icon: <MailOutlined />, href: "/invites" },
              {
                label: "Notifications",
                icon: <BellOutlined />,
                href: "/notifications",
              },
              { label: "Search", icon: <SearchOutlined />, href: "/search" },
              {
                label: "Settings",
                icon: <SettingOutlined />,
                href: "/settings",
              },
            ]}
            trigger={({ open: _open, ...props }) => (
              <button type="button" className={s.bottomItem} {...props}>
                <EllipsisOutlined />
                More
              </button>
            )}
          />
        </nav>
      </div>
    </ShellContext.Provider>,
  );
}
