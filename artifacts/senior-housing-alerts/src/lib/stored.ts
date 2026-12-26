import { useSyncExternalStore } from 'react';

/** A small localStorage-backed store. Falls back to memory if storage is blocked. */
export function createStored<T>(key: string, initial: T) {
  const listeners = new Set<() => void>();
  let value = load();

  function load(): T {
    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  }

  function get() {
    return value;
  }

  function set(next: T) {
    value = next;
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Private browsing or full storage: keep working for this visit.
    }
    listeners.forEach((notify) => notify());
  }

  function subscribe(notify: () => void) {
    listeners.add(notify);
    return () => {
      listeners.delete(notify);
    };
  }

  window.addEventListener('storage', (event) => {
    if (event.key === key) {
      value = load();
      listeners.forEach((notify) => notify());
    }
  });

  return { get, set, use: () => useSyncExternalStore(subscribe, get) };
}
