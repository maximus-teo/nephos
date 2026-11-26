import { describe, it, expect } from 'vitest';
import { makeCache } from '../src/lib/cache.js';

describe('makeCache', () => {
  it('returns stored value before TTL, undefined after', async () => {
    const c = makeCache<string>(() => 30);
    c.set('a', 'x');
    expect(c.get('a')).toBe('x');
    await new Promise(r => setTimeout(r, 40));
    expect(c.get('a')).toBeUndefined();
  });

  it('evicts oldest entries past the 10k cap', () => {
    const c = makeCache<string>(() => 60_000);
    for (let i = 0; i < 10_001; i++) c.set(`k${i}`, i.toString());
    expect(c.get('k0')).toBeUndefined();
    expect(c.get('k10000')).toBe('10000');
  });
});
