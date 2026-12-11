import { describe, it, expect } from 'vitest';
import { blueMoonIndices, harvestMoonIndices, solarSeasonLabel, harvestMoonLabel, type MoonEvent } from '../src/naming';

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

describe('solarSeasonLabel', () => {
  it('uses Northern-Hemisphere season names for lat >= 0', () => {
    expect(solarSeasonLabel('vernal-equinox', 52.23)).toBe('Vernal equinox');
    expect(solarSeasonLabel('summer-solstice', 52.23)).toBe('Summer solstice');
    expect(solarSeasonLabel('autumnal-equinox', 52.23)).toBe('Autumnal equinox');
    expect(solarSeasonLabel('winter-solstice', 52.23)).toBe('Winter solstice');
  });

  it('flips the season for lat < 0', () => {
    expect(solarSeasonLabel('vernal-equinox', -41.28)).toBe('Autumnal equinox');
    expect(solarSeasonLabel('summer-solstice', -41.28)).toBe('Winter solstice');
    expect(solarSeasonLabel('autumnal-equinox', -41.28)).toBe('Vernal equinox');
    expect(solarSeasonLabel('winter-solstice', -41.28)).toBe('Summer solstice');
  });

  it('keeps the canonical (northern) names at the equator', () => {
    expect(solarSeasonLabel('summer-solstice', 0)).toBe('Summer solstice');
  });
});

describe('harvestMoonLabel', () => {
  it('uses the harvest-moon tradition in the north, spring framing in the south', () => {
    expect(harvestMoonLabel(52.23)).toBe('Harvest moon (full moon)');
    expect(harvestMoonLabel(0)).toBe('Harvest moon (full moon)');
    expect(harvestMoonLabel(-33.87)).toBe('Spring full moon (harvest moon)');
  });
});
