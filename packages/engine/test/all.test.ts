import { describe, it, expect } from 'vitest';
import { getAllMoonEvents, type AnyMoonEvent, type GeoLocation } from '../src/all';

const loc: GeoLocation = { lat: 52.23, lon: 21 };

const count = (events: AnyMoonEvent[], pred: (e: AnyMoonEvent) => boolean): number =>
  events.filter(pred).length;

describe('getAllMoonEvents', () => {
  it('merges every event family for a full year, sorted by at', () => {
    const events = getAllMoonEvents(loc, new Date('2025-01-01'), new Date('2025-12-31'));
    const times = events.map(e => new Date(e.at).getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));

    // each family is present
    expect(count(events, e => e.type === 'vernal-equinox')).toBe(1);
    expect(count(events, e => e.type === 'summer-solstice')).toBe(1);
    expect(count(events, e => e.type === 'autumnal-equinox')).toBe(1);
    expect(count(events, e => e.type === 'winter-solstice')).toBe(1);
    expect(count(events, e => e.type === 'meteor-shower')).toBe(8);
    expect(count(events, e => e.type === 'perigee')).toBe(13);
    expect(count(events, e => e.type === 'apogee')).toBe(13);
    expect(count(events, e => e.type === 'full-moon')).toBeGreaterThanOrEqual(12);

    // no event outside [from, to]
    for (const e of events) {
      const t = new Date(e.at).getTime();
      expect(t).toBeGreaterThanOrEqual(Date.parse('2025-01-01'));
      expect(t).toBeLessThanOrEqual(Date.parse('2025-12-31T23:59:59.999Z'));
    }
  });

  it('annotates the 2025-10-07 full moon as both supermoon and harvest moon', () => {
    const events = getAllMoonEvents(loc, new Date('2025-10-01'), new Date('2025-10-31'));
    const fm = events.find(
      (e): e is AnyMoonEvent & { harvestMoon?: boolean } =>
        e.type === 'full-moon' && e.at.startsWith('2025-10-07'),
    );
    expect(fm).toBeDefined();
    expect(fm!.supermoon).toBe(true);
    expect(fm!.harvestMoon).toBe(true);
  });

  it('annotates a blue moon (second full moon of October 2039)', () => {
    const events = getAllMoonEvents(loc, new Date('2039-09-15'), new Date('2039-12-15'));
    const blue = events.filter(
      (e): e is AnyMoonEvent & { blueMoon?: boolean } =>
        e.type === 'full-moon' && e.blueMoon === true,
    );
    expect(blue).toHaveLength(1);
    expect(blue[0].at).toBe('2039-10-31T22:36:46.016Z');
  });

  it('keeps eclipses in the stream (two lunar total + two solar partial in 2025)', () => {
    const events = getAllMoonEvents(loc, new Date('2025-01-01'), new Date('2025-12-31'));
    expect(count(events, e => e.type === 'lunar-total')).toBe(2);
    expect(count(events, e => e.type === 'solar-partial')).toBe(2);
  });
});
