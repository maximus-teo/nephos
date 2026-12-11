import { describe, it, expect } from 'vitest';
import { blueMoonIndices, harvestMoonIndices, type MoonEvent } from '../src/naming';

const mk = (type: MoonEvent['type'], at: string, d = 385_000): MoonEvent => ({
  type,
  at,
  distanceKm: d,
});

describe('blueMoonIndices', () => {
  it('flags the second full moon in a UTC calendar month', () => {
    const events: MoonEvent[] = [
      mk('full-moon', '2039-10-01T10:34:54Z'),
      mk('new-moon', '2039-10-08T01:42:10Z'),
      mk('full-moon', '2039-10-31T22:36:46Z'),
    ];
    expect([...blueMoonIndices(events)]).toEqual([2]);
  });

  it('does not flag a lone full moon, and ignores phases other than full moons', () => {
    const events: MoonEvent[] = [
      mk('new-moon', '2025-10-08T01:42:10Z'),
      mk('new-moon', '2025-11-06T18:21:44Z'),
      mk('full-moon', '2025-11-05T13:19:46Z'),
    ];
    expect(blueMoonIndices(events).size).toBe(0);
  });

  it('treats months across a year boundary separately', () => {
    const events: MoonEvent[] = [
      mk('full-moon', '2025-12-04T23:14:34Z'),
      mk('full-moon', '2026-01-03T16:53:01Z'),
    ];
    expect(blueMoonIndices(events).size).toBe(0);
  });
});

describe('harvestMoonIndices', () => {
  it('flags the full moon closest in time to each autumnal equinox', () => {
    const events: MoonEvent[] = [
      mk('full-moon', '2025-09-07T04:26:54Z'), // ~15d before equinox
      mk('full-moon', '2025-10-07T03:48:03Z'), // ~15d after, slightly closer
      mk('new-moon', '2025-10-21T17:24:24Z'),
    ];
    const idx = harvestMoonIndices(events, ['2025-09-22T18:19:16Z']);
    expect([...idx]).toEqual([1]);
  });

  it('ignores equinoxes when there are no full moons in the list', () => {
    const events: MoonEvent[] = [mk('new-moon', '2025-10-08T01:42:10Z')];
    expect(harvestMoonIndices(events, ['2025-09-22T18:19:16Z']).size).toBe(0);
  });
});
