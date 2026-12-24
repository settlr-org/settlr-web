"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { type LoadFailure, toLoadFailure } from "../lib/errors";
import { beginReload } from "../lib/inflight";

export type Query<T> = {
  /** The last answer. Stays put while a reload is in flight. */
  data: T | undefined;
  /** True only before the first answer, so pages show one skeleton, not a flash per reload. */
  loading: boolean;
  /** Why the last attempt failed; null once an attempt succeeds. */
  failure: LoadFailure | null;
  /** Fetch again, keeping the current data on screen. Resolves when done. */
  reload: () => Promise<void>;
};

/**
 * A page's data as one value: load on mount, again when `deps` change, and
 * on demand. An answer from an older attempt (a dependency changed, the page
 * unmounted) is dropped, so callers never need a cancelled flag.
 */
export function usePageData<T>(
  fetcher: () => Promise<T>,
  deps: readonly unknown[],
  fallback: string,
  options: { initial?: T } = {},
): Query<T> {
  const [data, setData] = useState<T | undefined>(options.initial);
  const [loading, setLoading] = useState(options.initial === undefined);
  const [failure, setFailure] = useState<LoadFailure | null>(null);
  // The newest fetcher and fallback, read when an attempt starts, so neither
  // changes reload's identity.
  const latest = useRef({ fetcher, fallback });
  latest.current = { fetcher, fallback };
  const attempt = useRef(0);

  const hasData = useRef(options.initial !== undefined);
  const run = useCallback(async () => {
    const mine = ++attempt.current;
    // A reload (data already on screen) shows the shell's progress bar.
    const end = hasData.current ? beginReload() : () => {};
    try {
      const answer = await latest.current.fetcher();
      if (mine !== attempt.current) return;
      setData(answer);
      hasData.current = true;
      setFailure(null);
    } catch (cause) {
      if (mine !== attempt.current) return;
      setFailure(toLoadFailure(cause, latest.current.fallback));
    } finally {
      end();
      if (mine === attempt.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void run();
    return () => {
      // Whatever is in flight answers to nobody.
      attempt.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deps are the caller's query inputs
  }, [run, ...deps]);

  return { data, loading, failure, reload: run };
}
