import { useEffect, useEffectEvent, useState } from 'react';

/**
 * Loads data for `key` (latest wins). While a new key loads, the previous data stays available
 * (`stale` is true), so paged tables do not flash empty.
 * @template T
 * @param {string|null} key  null skips loading
 * @param {() => Promise<T>} load
 * @returns {{ data: T|undefined, error: Error|null, loading: boolean, stale: boolean }}
 */
export function useAsync(key, load) {
  const [state, setState] = useState({ key: null, data: undefined, error: null });
  const run = useEffectEvent(load);
  useEffect(() => {
    if (key == null) return undefined;
    let alive = true;
    Promise.resolve()
      .then(() => run())
      .then(
        (data) => alive && setState({ key, data, error: null }),
        (error) => alive && setState((s) => ({ key, data: s.data, error })),
      );
    return () => {
      alive = false;
    };
  }, [key]);
  const current = key != null && state.key === key;
  return {
    data: key == null ? undefined : state.data,
    error: current ? state.error : null,
    loading: key != null && !current,
    stale: key != null && !current && state.data !== undefined,
  };
}
