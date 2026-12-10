import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Cache } from './cache.js';

const MAX_ENTRIES = 10_000;

interface Entry<T> {
  value: T;
  expiresAt: number;
}

interface FileStore<T> {
  store: Map<string, Entry<T>>;
  loaded: boolean;
}

/**
 * TTL cache with the same semantics as makeCache(), persisted to a JSON file
 * so results survive process restarts (same city re-checked after a restart
 * does not cost another API call). The whole store is rewritten atomically
 * (write tmp + rename) on every set; stores stay small (cities x days).
 */
export function makeFileCache<T>(ttlFor: (key: string) => number, file: string): Cache<T> {
  const fs: FileStore<T> = { store: new Map(), loaded: false };

  function load(): void {
    if (fs.loaded) return;
    fs.loaded = true;
    let raw: string;
    try {
      raw = readFileSync(file, 'utf8');
    } catch {
      return; // missing or unreadable file: start empty
    }
    try {
      const parsed = JSON.parse(raw) as Record<string, Entry<T>>;
      const now = Date.now();
      for (const [key, entry] of Object.entries(parsed)) {
        if (entry && typeof entry.expiresAt === 'number' && entry.expiresAt > now) {
          fs.store.set(key, entry);
        }
      }
    } catch {
      // corrupt file: start empty
    }
  }

  function persist(): void {
    try {
      mkdirSync(dirname(file), { recursive: true });
      const tmp = `${file}.tmp`;
      writeFileSync(tmp, JSON.stringify(Object.fromEntries(fs.store)));
      renameSync(tmp, file);
    } catch {
      // persistence is best-effort; the in-memory copy still works
    }
  }

  function evict(): void {
    while (fs.store.size > MAX_ENTRIES) {
      const oldest = fs.store.keys().next().value as string | undefined;
      if (oldest === undefined) break;
      fs.store.delete(oldest);
    }
  }

  return {
    get(key: string): T | undefined {
      load();
      const entry = fs.store.get(key);
      if (!entry) return undefined;
      if (Date.now() > entry.expiresAt) {
        fs.store.delete(key);
        persist();
        return undefined;
      }
      return entry.value;
    },
    set(key: string, value: T): void {
      load();
      fs.store.set(key, { value, expiresAt: Date.now() + ttlFor(key) });
      evict();
      persist();
    },
    clear(): void {
      load();
      fs.store.clear();
      persist();
    },
  };
}
