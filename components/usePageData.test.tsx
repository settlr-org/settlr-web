import { act, renderHook, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { describe, expect, it } from "vitest";
import { usePageData } from "./usePageData";

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (cause: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe("usePageData", () => {
  it("loads once on mount and exposes the data", async () => {
    let calls = 0;
    const { result } = renderHook(() =>
      usePageData(
        async () => {
          calls += 1;
          return { n: 1 };
        },
        [],
        "Could not load.",
      ),
    );
    expect(result.current.loading).toBe(true);
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual({ n: 1 });
    expect(result.current.failure).toBeNull();
    expect(calls).toBe(1);
  });

  it("turns a rejection into a load failure with the fallback message", async () => {
    const { result } = renderHook(() =>
      usePageData(
        async () => {
          throw Object.assign(new Error(""), { status: 404 });
        },
        [],
        "No such thing.",
      ),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.failure).toEqual({
      message: "No such thing.",
      status: 404,
      kind: "missing",
    });
    expect(result.current.data).toBeUndefined();
  });

  it("refetches when a dependency changes and drops the stale answer", async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const { result, rerender } = renderHook(
      ({ key }: { key: number }) =>
        usePageData(
          () => (key === 1 ? first.promise : second.promise),
          [key],
          "x",
        ),
      { initialProps: { key: 1 } },
    );
    rerender({ key: 2 });
    await act(async () => {
      second.resolve("second");
      await second.promise;
    });
    await act(async () => {
      first.resolve("first");
      await first.promise;
    });
    expect(result.current.data).toBe("second");
    expect(result.current.loading).toBe(false);
  });

  it("keeps the old data on reload and clears an earlier failure", async () => {
    let attempt = 0;
    const { result } = renderHook(() =>
      usePageData(
        async () => {
          attempt += 1;
          if (attempt === 2) throw new Error("flaky");
          return attempt;
        },
        [],
        "x",
      ),
    );
    await waitFor(() => expect(result.current.data).toBe(1));
    await act(() => result.current.reload());
    expect(result.current.failure?.message).toBe("flaky");
    expect(result.current.data).toBe(1);
    expect(result.current.loading).toBe(false);
    await act(() => result.current.reload());
    expect(result.current.failure).toBeNull();
    expect(result.current.data).toBe(3);
  });

  it("starts ready when given initial data, and still refreshes", async () => {
    const { result } = renderHook(() =>
      usePageData(async () => "fresh", [], "x", { initial: "cached" }),
    );
    expect(result.current.loading).toBe(false);
    expect(result.current.data).toBe("cached");
    await waitFor(() => expect(result.current.data).toBe("fresh"));
  });

  it("settles once under StrictMode's double mount", async () => {
    let calls = 0;
    const { result } = renderHook(
      () =>
        usePageData(
          async () => {
            calls += 1;
            return calls;
          },
          [],
          "x",
        ),
      { wrapper: StrictMode },
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toBe(calls);
    expect(result.current.failure).toBeNull();
  });
});
