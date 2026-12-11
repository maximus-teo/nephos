import { describe, it, expect } from 'vitest';
import {
  getDaylightMoon,
  angleDiffDeg,
  MOON_MIN_ALTITUDE_DEG,
  MOON_MAX_SUN_DISTANCE_DEG,
  type GeoLocation,
} from '../src/daylightMoon';

const warsaw: GeoLocation = { lat: 52.23, lon: 21 };

describe('getDaylightMoon', () => {
  it('finds the 2025-08-12 daylight window: morning, before moonset at ~07:01Z', () => {
    const windows = getDaylightMoon(warsaw, new Date('2025-08-12T00:00:00Z'), new Date('2025-08-12T23:59:59Z'));
    expect(windows).toHaveLength(1);
    const w = windows[0];
    // Warsaw summer: sunrise ~03:14Z, sunset ~18:06Z; moon sets ~07:01Z
    expect(w.date).toBe('2025-08-12');
    const from = Date.parse(w.from);
    const to = Date.parse(w.to);
    expect(from).toBeGreaterThanOrEqual(Date.parse('2025-08-12T03:00:00Z'));
    expect(from).toBeLessThan(Date.parse('2025-08-12T04:30:00Z'));
    expect(to).toBeGreaterThanOrEqual(Date.parse('2025-08-12T06:30:00Z'));
    expect(to).toBeLessThanOrEqual(Date.parse('2025-08-12T07:30:00Z'));
    expect(w.moonAltDeg).toBeGreaterThanOrEqual(MOON_MIN_ALTITUDE_DEG);
    expect(w.sunDistanceDeg).toBeGreaterThanOrEqual(MOON_MAX_SUN_DISTANCE_DEG);
    // ~90% illuminated waning gibbous that week
    expect(w.illumFraction).toBeGreaterThan(0.8);
  });

  it('reports windows for consecutive days that lengthen as the moon sets later', () => {
    const windows = getDaylightMoon(warsaw, new Date('2025-08-12T00:00:00Z'), new Date('2025-08-15T00:00:00Z'));
    expect(windows.map(w => w.date)).toEqual(['2025-08-12', '2025-08-13', '2025-08-14']);
    const lengths = windows.map(w => Date.parse(w.to) - Date.parse(w.from));
    for (let i = 1; i < lengths.length; i++) {
      expect(lengths[i]).toBeGreaterThan(lengths[i - 1]);
    }
  });

  it('drops the new-moon days of May 2025 (glare) but keeps the pre-new-moon morning of May 10', () => {
    const windows = getDaylightMoon(warsaw, new Date('2025-05-09T00:00:00Z'), new Date('2025-05-15T00:00:00Z'));
    const dates = windows.map(w => w.date);
    expect(dates).not.toContain('2025-05-11'); // new moon
    expect(dates).not.toContain('2025-05-12');
    expect(dates).not.toContain('2025-05-13');
    expect(dates).toContain('2025-05-10');
  });

  it('keeps windows inside their UTC day and respects [from, to]', () => {
    const windows = getDaylightMoon(warsaw, new Date('2025-05-01T00:00:00Z'), new Date('2025-06-01T00:00:00Z'));
    expect(windows.length).toBeGreaterThan(10);
    for (const w of windows) {
      const from = Date.parse(w.from);
      const to = Date.parse(w.to);
      expect(to).toBeGreaterThan(from);
      const dayStart = Date.parse(`${w.date}T00:00:00Z`);
      expect(from).toBeGreaterThanOrEqual(dayStart);
      expect(from).toBeLessThan(dayStart + 86_400_000);
    }
  });

  it('handles the polar midnight sun without crashing (Svalbard, August)', () => {
    const windows = getDaylightMoon({ lat: 78.2, lon: 15.6 }, new Date('2025-08-10T00:00:00Z'), new Date('2025-08-13T00:00:00Z'));
    for (const w of windows) {
      expect(w.moonAltDeg).toBeGreaterThanOrEqual(MOON_MIN_ALTITUDE_DEG);
    }
  });

  it('returns [] for a window where the moon never shares the sky (all candidates filtered)', () => {
    // A 1-day slice during the 2025 new moon yields no observable windows.
    const windows = getDaylightMoon(warsaw, new Date('2025-05-11T00:00:00Z'), new Date('2025-05-11T23:59:59Z'));
    expect(windows).toHaveLength(0);
  });
});

describe('angleDiffDeg', () => {
  it('is the wrap-aware shortest angle', () => {
    expect(angleDiffDeg(350, 10)).toBe(20);
    expect(angleDiffDeg(0, 180)).toBe(180);
    expect(angleDiffDeg(90, 100)).toBe(10);
    expect(angleDiffDeg(10, 90)).toBe(80);
    expect(angleDiffDeg(0, 0)).toBe(0);
  });
});
