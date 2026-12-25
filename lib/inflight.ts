/**
 * How many page reloads are running right now, for the shell's quiet progress
 * bar. Only reloads count (a first load shows a skeleton instead).
 */
let count = 0;
const listeners = new Set<() => void>();

export function beginReload(): () => void {
  count += 1;
  listeners.forEach((l) => l());
  let done = false;
  return () => {
    if (done) return;
    done = true;
    count -= 1;
    listeners.forEach((l) => l());
  };
}

export function subscribeReloads(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const reloadsInFlight = () => count;
