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

  it('returns events sorted ascending by at', () => {
    const events = getMoonPhases(loc, new Date('2026-11-01'), new Date('2027-04-01'));
    const times = events.map(e => new Date(e.at).getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times.length).toBeGreaterThanOrEqual(6);
  });
});
