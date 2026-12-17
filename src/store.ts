import { useEffect, useState } from 'react';

// Tiny refresh bus: every write calls notify(); every query hook re-runs.
const subs = new Set<() => void>();
export const notify = () => subs.forEach((f) => f());

export function useQuery<T>(fn: () => T, deps: unknown[] = []): T {
  const [value, setValue] = useState<T>(fn);
  useEffect(() => {
    const run = () => setValue(fn());
    run();
    subs.add(run);
    return () => {
      subs.delete(run);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}
