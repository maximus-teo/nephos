import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { makeFileCache } from '../src/lib/fileCache.js';

const HOUR = 3_600_000;

describe('file cache', () => {
  function makeFile(name: string) {
    return join(mkdtempSync(join(tmpdir(), 'filecache-')), name);
  }

  it('persists entries: a new instance (simulated restart) reads them back', () => {
    const file = makeFile('cache.json');
    const first = makeFileCache<string>(() => HOUR, file);
    first.set('k1', 'v1');

    const second = makeFileCache<string>(() => HOUR, file);
    expect(second.get('k1')).toBe('v1');
  });

  it('expires entries across restarts', () => {
    const file = makeFile('cache.json');
    const first = makeFileCache<string>(() => -1, file); // already expired
    first.set('k1', 'v1');

    const second = makeFileCache<string>(() => -1, file);
    expect(second.get('k1')).toBeUndefined();
  });

  it('starts empty when the file is missing and tolerates corrupt files', () => {
    const missing = makeFile('nope.json');
    const a = makeFileCache<string>(() => HOUR, missing);
    expect(a.get('k1')).toBeUndefined();

    const corrupt = makeFile('corrupt.json');
    a.set('k1', 'v1');
    writeFileSync(corrupt, '{not json');
    const b = makeFileCache<string>(() => HOUR, corrupt);
    expect(b.get('k1')).toBeUndefined();
  });

  it('clear() removes persisted entries', () => {
    const file = makeFile('cache.json');
    const a = makeFileCache<string>(() => HOUR, file);
    a.set('k1', 'v1');
    a.clear();

    const b = makeFileCache<string>(() => HOUR, file);
    expect(b.get('k1')).toBeUndefined();
  });
});
