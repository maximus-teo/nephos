import { describe, it, expect } from 'vitest';
import { getEclipses, type GeoLocation } from '../src/eclipse';
import { getAllMoonEvents } from '../src/all';

const loc: GeoLocation = { lat: 52.23, lon: 21 }; // Warsaw

describe('getEclipses', () => {
  it('finds the 2026-02-17 annular solar eclipse, not visible from Warsaw', () => {
    const evs = getEclipses(loc, new Date('2026-02-01'), new Date('2026-03-01'));
    expect(evs).toHaveLength(1);
    expect(evs[0].type).toBe('solar-annular');
    expect(evs[0].at).toMatch(/^2026-02-17/);
    expect(evs[0].visible).toBe(false);
  });

  it('finds the 2026-08-28 partial lunar eclipse, visible from Warsaw', () => {
    const evs = getEclipses(loc, new Date('2026-08-01'), new Date('2026-09-15'));
    const lunar = evs.filter(e => e.type.startsWith('lunar'));
    expect(lunar).toHaveLength(1);
    expect(lunar[0].type).toBe('lunar-partial');
    expect(lunar[0].at).toMatch(/^2026-08-28/);
    expect(lunar[0].visible).toBe(true);
  });

  it('marks the 2026-08-12 total solar eclipse (global) as visible from Warsaw (local partial, obscuration 0.83)', () => {
    const evs = getEclipses(loc, new Date('2026-08-01'), new Date('2026-09-15'));
    const solar = evs.filter(e => e.type.startsWith('solar'));
    expect(solar).toHaveLength(1);
    expect(solar[0].type).toBe('solar-total');
    expect(solar[0].visible).toBe(true);
  });

  it('returns [] when no eclipse occurs in the window', () => {
    const evs = getEclipses(loc, new Date('2026-05-01'), new Date('2026-06-01'));
    expect(evs).toEqual([]);
  });
});

describe('getAllMoonEvents', () => {
  it('unions moon phases and eclipses, sorted by at', () => {
    const events = getAllMoonEvents(loc, new Date('2026-08-01'), new Date('2027-01-01'));
    const times = events.map(e => new Date(e.at).getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
    const types = events.map(e => e.type);
    expect(types).toContain('full-moon');
    expect(types).toContain('lunar-partial');
    expect(types).toContain('solar-total');
  });

  it('annotates supermoon on the closest full moon within the window', () => {
    // real supermoon: full moon 2026-06-15 at 357 208 km
    const events = getAllMoonEvents(loc, new Date('2026-06-01'), new Date('2026-07-01'));
    const supermoons = events.filter(e => e.supermoon === true);
    expect(supermoons).toHaveLength(1);
    expect(new Date(supermoons[0].at).toISOString()).toMatch(/^2026-06-15/);
    expect(supermoons[0].type).toBe('full-moon');
  });
});
