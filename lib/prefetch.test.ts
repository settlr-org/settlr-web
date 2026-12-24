import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearApiCache, clearSession, saveSession } from "./api";
import {
  prefetchRouteData,
  resetPrefetchCooldown,
  routeRequests,
  WALLET_REFS,
} from "./prefetch";
import { buildLedgerQuery, periodContaining } from "./wallet";

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => void values.delete(key),
    setItem: (key, value) => void values.set(key, String(value)),
  };
}

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

describe("hover prefetch", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  const requested = () =>
    fetchMock.mock.calls.map((call) =>
      String(call[0]).replace("/api-proxy", ""),
    );

  beforeEach(() => {
    Object.defineProperties(window, {
      localStorage: { configurable: true, value: memoryStorage() },
      sessionStorage: { configurable: true, value: memoryStorage() },
    });
    clearSession();
    resetPrefetchCooldown();
    fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/me/settings"))
        return Promise.resolve(json({ month_start_day: 1 }));
      return Promise.resolve(json({ data: [] }));
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-15T12:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    clearApiCache();
  });

  it("maps a page to the requests it makes on mount", async () => {
    expect(await routeRequests("/groups")).toEqual([
      "/api/v1/groups",
      "/api/v1/me/balances",
    ]);
    expect(await routeRequests("/wallet/planned")).toEqual([
      ...WALLET_REFS,
      "/api/v1/planned",
    ]);
    expect(await routeRequests("/nowhere")).toEqual([]);
  });

  it("derives the wallet period from the user's settings", async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) =>
      Promise.resolve(
        String(input).endsWith("/api/v1/me/settings")
          ? json({ month_start_day: 10 })
          : json({ data: [] }),
      ),
    );
    const requests = await routeRequests("/wallet");
    const expected = buildLedgerQuery({
      period: periodContaining(new Date(), 10),
    });
    expect(requests.at(-1)).toBe(`/api/v1/overview${expected}`);
    expect(expected).not.toBe(
      buildLedgerQuery({ period: periodContaining(new Date(), 1) }),
    );
  });

  it("does nothing without a session", async () => {
    await prefetchRouteData("/groups");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("warms the cache once per route, ignoring the query string", async () => {
    saveSession({ access_token: "t" });
    await prefetchRouteData("/groups?new=1");
    await prefetchRouteData("/groups");
    await vi.runAllTimersAsync();
    expect(requested()).toEqual(["/api/v1/groups", "/api/v1/me/balances"]);
  });

  it("swallows failures so a hover can never surface an error", async () => {
    saveSession({ access_token: "t" });
    fetchMock.mockResolvedValue(new Response("nope", { status: 500 }));
    await expect(prefetchRouteData("/friends")).resolves.toBeUndefined();
    await vi.runAllTimersAsync();
    expect(requested()).toEqual([
      "/api/v1/friends",
      "/api/v1/friends/requests",
    ]);
  });
});
