export interface Cache<T> {
  get(key: string): T | undefined;
  set(key: string, value: T): void;
  clear(): void;
}

const MAX_ENTRIES = 10_000;

interface Entry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Minimal in-memory TTL cache. `ttlFor(key)` returns the TTL in ms for a
 * given key, evaluated at set time. Expired entries read as undefined and
 * are dropped. When the entry count exceeds MAX_ENTRIES, oldest-inserted
 * entries are evicted first.
 */
export function makeCache<T>(ttlFor: (key: string) => number): Cache<T> {
  const store = new Map<string, Entry<T>>();

  function evict() {
    while (store.size > MAX_ENTRIES) {
      const oldest = store.keys().next().value as string | undefined;
      if (oldest === undefined) break;
      store.delete(oldest);
    }
  }

  return {
    get(key: string): T | undefined {
      const entry = store.get(key);
      if (!entry) return undefined;
      if (Date.now() > entry.expiresAt) {
        store.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key: string, value: T): void {
      if (store.has(key)) store.delete(key);
      store.set(key, { value, expiresAt: Date.now() + ttlFor(key) });
      evict();
    },
    clear(): void {
      store.clear();
    },
  };
}
