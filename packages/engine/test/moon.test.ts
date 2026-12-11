import { describe, it, expect } from 'vitest';
import { getMoonPhases, type GeoLocation } from '../src/moon';

const loc: GeoLocation = { lat: 52.23, lon: 21 };

describe('getMoonPhases', () => {
  it('finds the 2026-12-24 full moon within 30 min and a realistic distance', () => {
    const events = getMoonPhases(loc, new Date('2026-11-20'), new Date('2027-03-01'));
    const fm = events.filter(e => e.type === 'full-moon');
    // full moons: 2026-11-24, 2026-12-24, 2027-01-22, 2027-02-20
    expect(fm).toHaveLength(4);
    const last = new Date(fm[3].at).getTime();
    expect(Math.abs(last - Date.parse('2027-02-20T23:24:07Z'))).toBeLessThan(30 * 60_000);
    expect(fm[3].distanceKm).toBeGreaterThan(360_000);
    expect(fm[3].distanceKm).toBeLessThan(365_000);
  });

  it('finds one new moon (2026-12-09) between 2026-12-01 and 2027-01-05', () => {
    const events = getMoonPhases(loc, new Date('2026-12-01'), new Date('2027-01-05'));
    const nm = events.filter(e => e.type === 'new-moon');
    expect(nm).toHaveLength(1);
    expect(new Date(nm[0].at).toISOString()).toMatch(/^2026-12-09/);
  });

  it('finds the 2025-01-06 first quarter and 2025-01-21 last quarter', () => {
    const events = getMoonPhases(loc, new Date('2025-01-01'), new Date('2025-02-01'));
    const fq = events.filter(e => e.type === 'first-quarter');
    const lq = events.filter(e => e.type === 'last-quarter');
    expect(fq).toHaveLength(1);
    expect(Math.abs(Date.parse(fq[0].at) - Date.parse('2025-01-06T23:56:51Z'))).toBeLessThan(30 * 60_000);
    expect(lq).toHaveLength(1);
    expect(Math.abs(Date.parse(lq[0].at) - Date.parse('2025-01-21T20:31:26Z'))).toBeLessThan(30 * 60_000);
  });

  it('covers a full year: 12 of each phase type', () => {
    const events = getMoonPhases(loc, new Date('2025-01-01'), new Date('2025-12-31'));
    for (const type of ['new-moon', 'first-quarter', 'full-moon', 'last-quarter'] as const) {
      expect(events.filter(e => e.type === type).length).toBeGreaterThanOrEqual(12);
    }
  });

  it('returns events sorted ascending by at', () => {
    const events = getMoonPhases(loc, new Date('2026-11-01'), new Date('2027-04-01'));
    const times = events.map(e => new Date(e.at).getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times.length).toBeGreaterThanOrEqual(6);
  });
});
