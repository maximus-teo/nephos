import { describe, it, expect } from 'vitest';
import { getSolarEvents, type GeoLocation } from '../src/solar';

const loc: GeoLocation = { lat: 52.23, lon: 21 };
const HOUR = 3600_000;

describe('getSolarEvents', () => {
  it('finds all four 2025 events within an hour of the published times', () => {
    const events = getSolarEvents(loc, new Date('2025-01-01'), new Date('2025-12-31'));
    expect(events).toHaveLength(4);
    const expected: Array<[string, string]> = [
      ['vernal-equinox', '2025-03-20T09:01:53Z'],
      ['summer-solstice', '2025-06-21T02:42:10Z'],
      ['autumnal-equinox', '2025-09-22T18:19:16Z'],
      ['winter-solstice', '2025-12-21T15:03:03Z'],
    ];
    for (const [type, at] of expected) {
      const e = events.find(x => x.type === type);
      expect(e, type).toBeDefined();
      expect(Math.abs(Date.parse(e!.at) - Date.parse(at))).toBeLessThan(HOUR);
    }
    // sorted ascending
    const times = events.map(e => new Date(e.at).getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it('finds one event per target longitude per year over a long window', () => {
    const events = getSolarEvents(loc, new Date('2025-01-01'), new Date('2026-12-31'));
    for (const type of [
      'vernal-equinox',
      'summer-solstice',
      'autumnal-equinox',
      'winter-solstice',
    ] as const) {
      expect(events.filter(e => e.type === type)).toHaveLength(2);
    }
  });

  it('respects the window boundaries (no events outside [from, to])', () => {
    const events = getSolarEvents(loc, new Date('2025-06-01'), new Date('2025-08-01'));
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('summer-solstice');
    const t = Date.parse(events[0].at);
    expect(t).toBeGreaterThanOrEqual(Date.parse('2025-06-01'));
    expect(t).toBeLessThanOrEqual(Date.parse('2025-08-01'));
  });
});
