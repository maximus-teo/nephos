import { describe, it, expect } from 'vitest';
import { getGoldenHourMinutes, getSunEventTimes, type GeoLocation } from '../src/goldenhour';

const ottawa: GeoLocation = { lat: 45.41, lon: -75.7 };
const reykjavik: GeoLocation = { lat: 64.1, lon: -21.9 };
const tromso: GeoLocation = { lat: 69.65, lon: 18.96 };

describe('getGoldenHourMinutes', () => {
  it('gives ~39 min at 45N in December (±10 min) for both events', () => {
    const g = getGoldenHourMinutes(ottawa, new Date('2026-12-01'));
    expect(g.sunsetMin).toBeGreaterThan(29);
    expect(g.sunsetMin).toBeLessThan(49);
    expect(g.sunriseMin).toBeGreaterThan(29);
    expect(g.sunriseMin).toBeLessThan(49);
  });

  it('is larger at higher latitude on the same date (winter)', () => {
    const gLow = getGoldenHourMinutes(ottawa, new Date('2026-12-01'));
    const gHigh = getGoldenHourMinutes(reykjavik, new Date('2026-12-01'));
    expect(gHigh.sunsetMin).toBeGreaterThan(gLow.sunsetMin!);
  });

  it('returns null for events that do not occur (midnight sun: Tromsø June sunrise/sunset)', () => {
    const g = getGoldenHourMinutes(tromso, new Date('2026-06-21'));
    expect(g.sunsetMin ?? g.sunriseMin ?? 'both-null').toBe('both-null');
  });
});

describe('getSunEventTimes', () => {
  it('finds the horizon crossings for Ottawa 2026-12-01 (~12:27Z / ~21:15Z UTC ±10 min)', () => {
    const e = getSunEventTimes(ottawa, new Date('2026-12-01'));
    expect(e.sunrise).not.toBeNull();
    expect(e.sunset).not.toBeNull();
    expect(Math.abs(e.sunrise!.getTime() - Date.parse('2026-12-01T12:27:49Z'))).toBeLessThan(10 * 60_000);
    expect(Math.abs(e.sunset!.getTime() - Date.parse('2026-12-01T21:15:40Z'))).toBeLessThan(10 * 60_000);
  });

  it('returns nulls for a day with no crossings (Tromsø 2026-06-21)', () => {
    const e = getSunEventTimes(tromso, new Date('2026-06-21'));
    expect(e.sunrise).toBeNull();
    expect(e.sunset).toBeNull();
  });
});
