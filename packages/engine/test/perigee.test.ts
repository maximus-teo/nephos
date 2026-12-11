import { describe, it, expect } from 'vitest';
import { getPerigeeApogee, type GeoLocation } from '../src/perigee';
import { AstroTime, GeoMoonState, KM_PER_AU } from 'astronomy-engine';

const loc: GeoLocation = { lat: 52.23, lon: 21 };

function distanceKm(t: number): number {
  const state = GeoMoonState(new AstroTime(new Date(t)));
  return Math.hypot(state.x, state.y, state.z) * KM_PER_AU;
}

describe('getPerigeeApogee', () => {
  it('finds 13 perigees and 13 apogees in 2025, in range and realistic', () => {
    const events = getPerigeeApogee(loc, new Date('2025-01-01'), new Date('2025-12-31'));
    const perigees = events.filter(e => e.type === 'perigee');
    const apogees = events.filter(e => e.type === 'apogee');
    expect(perigees).toHaveLength(13);
    expect(apogees).toHaveLength(13);
    for (const p of perigees) {
      expect(p.distanceKm).toBeGreaterThan(355_000);
      expect(p.distanceKm).toBeLessThan(371_000);
    }
    for (const a of apogees) {
      expect(a.distanceKm).toBeGreaterThan(403_000);
      expect(a.distanceKm).toBeLessThan(407_500);
    }
  });

  it('is sorted ascending and alternates perigee/apogee', () => {
    const events = getPerigeeApogee(loc, new Date('2025-01-01'), new Date('2025-12-31'));
    const times = events.map(e => new Date(e.at).getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
    for (let i = 1; i < events.length; i++) {
      expect(events[i].type).not.toBe(events[i - 1].type);
    }
  });

  it('pinpoints the 2025-04-27 perigee (~357 110 km, 16:18 UTC)', () => {
    const events = getPerigeeApogee(loc, new Date('2025-04-25'), new Date('2025-04-29'));
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('perigee');
    expect(Math.abs(Date.parse(events[0].at) - Date.parse('2025-04-27T16:18:15Z'))).toBeLessThan(10 * 60_000);
    expect(events[0].distanceKm).toBeGreaterThanOrEqual(357_000);
    expect(events[0].distanceKm).toBeLessThanOrEqual(357_300);
  });

  it('returns an extremum: distance at the event is lower (perigee) / higher (apogee) than ±12 h samples', () => {
    const events = getPerigeeApogee(loc, new Date('2025-03-01'), new Date('2025-04-30'));
    for (const e of events) {
      const t = Date.parse(e.at);
      const before = distanceKm(t - 12 * 3600_000);
      const after = distanceKm(t + 12 * 3600_000);
      if (e.type === 'perigee') {
        expect(e.distanceKm).toBeLessThan(before);
        expect(e.distanceKm).toBeLessThan(after);
      } else {
        expect(e.distanceKm).toBeGreaterThan(before);
        expect(e.distanceKm).toBeGreaterThan(after);
      }
    }
  });

  it('respects the window boundaries', () => {
    const events = getPerigeeApogee(loc, new Date('2025-01-01'), new Date('2025-01-15'));
    // perigee 2025-01-07 is in; apogee 2025-01-21 is out
    expect(events.map(e => e.type)).toEqual(['perigee']);
    const t = Date.parse(events[0].at);
    expect(t).toBeGreaterThanOrEqual(Date.parse('2025-01-01'));
    expect(t).toBeLessThanOrEqual(Date.parse('2025-01-15'));
  });
});
