// Warm the API cache for the page a link points to, so that the page can
// render from readApiCache() the moment it mounts instead of waiting a
// round trip. Every page is a client component that fetches on mount, so
// prefetching the route alone (which next/link does) still leaves the
// slowest part, the API call, for after the click.
import { apiFetch, hasSession } from "./api";
import { buildBudgetQuery } from "./planning";
import { readShowAdjustments } from "./prefs";
import {
  buildLedgerQuery,
  periodContaining,
  type WalletSettings,
} from "./wallet";

export const WALLET_REFS = [
  "/api/v1/accounts",
  "/api/v1/categories",
  "/api/v1/tags",
  "/api/v1/me/settings",
] as const;
const SETTINGS = "/api/v1/me/settings";

/** The requests a page issues on mount, by pathname. Keep in step with the pages. */
export async function routeRequests(pathname: string): Promise<string[]> {
  switch (pathname) {
    case "/overview": {
      const period = await currentPeriod();
      return [
        "/api/v1/me/balances",
        "/api/v1/groups",
        ...WALLET_REFS,
        `/api/v1/overview${buildLedgerQuery({ period })}`,
        `/api/v1/ledger${buildLedgerQuery({
          limit: 6,
          hideAdjustments: !readShowAdjustments(),
        })}`,
      ];
    }
    case "/groups":
      return ["/api/v1/groups", "/api/v1/me/balances"];
    case "/friends":
      return ["/api/v1/friends", "/api/v1/friends/requests"];
    case "/activity":
      return ["/api/v1/activity?limit=100", "/api/v1/groups"];
    case "/invites":
      return ["/api/v1/groups", "/api/v1/friends", "/api/v1/invites"];
    case "/notifications":
      return ["/api/v1/notifications?limit=100"];
    case "/personal":
      return [
        "/api/v1/personal/expenses",
        "/api/v1/categories",
        "/api/v1/personal/stats",
        `/api/v1/personal/budget?month=${new Date().toISOString().slice(0, 7)}`,
      ];
    case "/settings":
      return [
        "/api/v1/me/notification-preferences",
        "/api/v1/auth/sessions",
        "/api/v1/me/payment-info",
      ];
    case "/wallet": {
      const period = await currentPeriod();
      return [
        ...WALLET_REFS,
        `/api/v1/overview${buildLedgerQuery({ period })}`,
      ];
    }
    case "/wallet/budgets": {
      const period = await currentPeriod();
      return [...WALLET_REFS, `/api/v1/budgets${buildBudgetQuery(period)}`];
    }
    case "/wallet/planned":
      return [...WALLET_REFS, "/api/v1/planned"];
    case "/wallet/loans":
    case "/wallet/reports":
      return [...WALLET_REFS];
    default:
      return [];
  }
}

// The wallet period depends on the user's month start day, which comes from
// their settings; fetching those first is itself part of warming the page.
async function currentPeriod() {
  let startDay = 1;
  try {
    startDay = (await apiFetch<WalletSettings>(SETTINGS)).month_start_day ?? 1;
  } catch {
    // Fall back to calendar months; the page corrects itself once it loads.
  }
  return periodContaining(new Date(), startDay);
}

const PREFETCH_COOLDOWN_MS = 30_000;
const lastPrefetch = new Map<string, number>();

/**
 * Warm the API cache for a link target. Safe to call on every hover: the
 * same route is not re-fetched within the cooldown, failures are ignored,
 * and nothing happens without a session.
 */
export async function prefetchRouteData(href: string) {
  if (typeof window === "undefined" || !hasSession()) return;
  const pathname = href.split(/[?#]/)[0];
  const now = Date.now();
  if ((lastPrefetch.get(pathname) ?? 0) > now - PREFETCH_COOLDOWN_MS) return;
  lastPrefetch.set(pathname, now);
  let requests: string[];
  try {
    requests = await routeRequests(pathname);
  } catch {
    return;
  }
  for (const path of requests) void apiFetch(path).catch(() => undefined);
}

/** For tests. */
export const resetPrefetchCooldown = () => lastPrefetch.clear();
