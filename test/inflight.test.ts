import { describe, expect, it, vi } from "vitest";
import {
  beginReload,
  reloadsInFlight,
  subscribeReloads,
} from "../lib/inflight";

describe("reload counter", () => {
  it("counts open reloads, tells subscribers, and ends each one once", () => {
    const listener = vi.fn();
    const stop = subscribeReloads(listener);
    const endA = beginReload();
    const endB = beginReload();
    expect(reloadsInFlight()).toBe(2);
    endA();
    endA();
    expect(reloadsInFlight()).toBe(1);
    endB();
    expect(reloadsInFlight()).toBe(0);
    expect(listener).toHaveBeenCalledTimes(4);
    stop();
    beginReload()();
    expect(listener).toHaveBeenCalledTimes(4);
  });
});
