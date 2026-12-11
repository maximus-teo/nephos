import {
  AstroTime,
  Body,
  EquatorFromVector,
  GeoVector,
  Horizon,
  MoonPhase,
  Observer,
  SearchAltitude,
  type Vector,
} from 'astronomy-engine';
import type { GeoLocation } from './moon.js';

export interface DaylightMoonWindow {
  /** UTC calendar date of the containing day (YYYY-MM-DD) */
  date: string;
  /** ISO 8601 UTC: both Sun and Moon are up from here */
  from: string;
  /** ISO 8601 UTC: ... to here */
  to: string;
  /** Moon topocentric altitude (deg) at the window midpoint */
  moonAltDeg: number;
  /** Apparent Moon-Sun angular separation (deg) at the window midpoint */
  sunDistanceDeg: number;
  /** Moon illuminated fraction 0..1 at the window midpoint */
  illumFraction: number;
}

const DAY = 86_400_000;
const HOUR = 3_600_000;
/**
 * Altitude (deg) an object must cross for "up" intervals. The library's
 * standard rise/set value, corrected for atmospheric refraction.
 */
const HORIZON_DEG = -0.566;
/**
 * Require this much altitude for a window to be reported: a Moon a degree or
 * two up is lost in horizon haze, and it keeps windows meaningful to show.
 */
export const MOON_MIN_ALTITUDE_DEG = 5;
/**
 * Moon-Sun separation below which the Moon is lost in the Sun's glare and is
 * effectively invisible to the naked eye.
 */
export const MOON_MAX_SUN_DISTANCE_DEG = 20;
/** Windows shorter than this are noise (e.g. a body grazing the horizon). */
const MIN_WINDOW_MS = 10 * 60_000;
/** Recursion cap for splitting windows whose midpoint fails the criteria. */
const MAX_SPLIT_DEPTH = 4;

/** Topocentric altitude (deg) of `body` at epoch ms `t` for `observer`. */
function bodyAltitude(body: Body, t: number, observer: Observer): number {
  const time = new AstroTime(new Date(t));
  const vec: Vector = GeoVector(body, time, false);
  const { ra, dec } = EquatorFromVector(vec);
  return Horizon(time, observer, ra, dec, 'normal').altitude;
}

/** Apparent angular separation (deg) between the Moon and the Sun. */
function moonSunDistance(t: number): number {
  // MoonPhase: apparent ecliptic longitude of the Moon ahead of the Sun.
  const p = MoonPhase(new AstroTime(new Date(t)));
  const d = Math.abs(p - 180) % 360;
  return Math.min(d, 360 - d);
}

/** Smallest angle (deg) between two ecliptic longitudes, wrap-aware. */
export function angleDiffDeg(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
}

/** Illuminated fraction 0..1 of the Moon at epoch ms `t`. */
function moonIllumination(t: number): number {
  const phase = MoonPhase(new AstroTime(new Date(t)));
  return (1 - Math.cos((phase * Math.PI) / 180)) / 2;
}

interface Interval {
  start: number;
  end: number;
}

/**
 * Intervals within [start, end] when the given body is above the horizon
 * (refraction-corrected), derived from its rise/set crossings in a
 * surrounding search window. Handles polar no-rise / no-set days.
 */
function upIntervals(
  body: Body,
  observer: Observer,
  start: number,
  end: number,
): Interval[] {
  // Search a surrounding window so crossings just outside [start, end] are
  // found; the state at `start` is taken from the actual altitude.
  const searchStart = start - DAY;
  const limitDays = 3; // covers [start - 1d, end + 1d] for end - start <= 2d

  interface Cross {
    t: number;
    up: boolean;
  }
  const crosses: Cross[] = [];
  let cursor = new Date(searchStart);
  while (cursor.getTime() < end + DAY) {
    const rise = SearchAltitude(body, observer, 1, cursor, limitDays, HORIZON_DEG);
    const set = SearchAltitude(body, observer, -1, cursor, limitDays, HORIZON_DEG);
    const next =
      [rise && { t: rise.date.getTime(), up: true }, set && { t: set.date.getTime(), up: false }]
        .filter((c): c is Cross => c !== null && c !== undefined)
        .sort((a, b) => a.t - b.t)[0];
    if (!next) break; // no crossing found anywhere in the span: polar day/night
    const t = next.t;
    if (t > end + HOUR) break;
    crosses.push({ t, up: next.up });
    cursor = new Date(t + 60_000);
  }
  crosses.sort((a, b) => a.t - b.t);

  if (crosses.length === 0) {
    // No crossings: the body is up or down for the whole interval.
    return bodyAltitude(body, (start + end) / 2, observer) > HORIZON_DEG
      ? [{ start, end }]
      : [];
  }

  const intervals: Interval[] = [];
  let up = bodyAltitude(body, start, observer) > HORIZON_DEG;
  let edge = start;
  for (const c of crosses) {
    const t = Math.min(Math.max(c.t, start), end);
    if (up && t > edge) intervals.push({ start: edge, end: t });
    up = c.up;
    edge = t;
  }
  if (up && end > edge) intervals.push({ start: edge, end });
  return intervals;
}

const intersect = (a: Interval, b: Interval): Interval | null => {
  const start = Math.max(a.start, b.start);
  const end = Math.min(a.end, b.end);
  return end > start ? { start, end } : null;
};

/**
 * Emits [a, b] as one window when its midpoint is genuinely observable, or
 * splits it (glare / low altitude can change within a window, e.g. the Moon
 * setting while still far from the Sun, or an evening crescent drifting into
 * the glare cone).
 */
function filterWindow(
  observer: Observer,
  a: number,
  b: number,
  depth: number,
  out: DaylightMoonWindow[],
): void {
  if (b - a < MIN_WINDOW_MS) return;
  const mid = (a + b) / 2;
  const alt = bodyAltitude(Body.Moon, mid, observer);
  const dist = moonSunDistance(mid);
  if (alt < MOON_MIN_ALTITUDE_DEG || dist < MOON_MAX_SUN_DISTANCE_DEG) {
    if (depth >= MAX_SPLIT_DEPTH) return;
    filterWindow(observer, a, mid, depth + 1, out);
    filterWindow(observer, mid, b, depth + 1, out);
    return;
  }
  out.push({
    date: new Date(mid).toISOString().slice(0, 10),
    from: new Date(a).toISOString(),
    to: new Date(b).toISOString(),
    moonAltDeg: Math.round(alt * 10) / 10,
    sunDistanceDeg: Math.round(dist * 10) / 10,
    illumFraction: Math.round(moonIllumination(mid) * 1000) / 1000,
  });
}

/**
 * Finds the time windows in [from, to] when both the Sun and the Moon are
 * up together for the observer location - "daylight moon" viewing
 * opportunities.
 *
 * For each UTC day, the Sun's and Moon's above-horizon intervals (from
 * rise/set crossings) are intersected. Candidate windows are dropped or
 * split when, at their midpoint, the Moon is below MOON_MIN_ALTITUDE_DEG or
 * within MOON_MAX_SUN_DISTANCE_DEG of the Sun (glare).
 *
 * Returns at most one entry per (day, window); most days have 0 or 1.
 * Same-day windows are reported under the UTC date of their midpoint.
 */
export function getDaylightMoon(
  origin: GeoLocation,
  from: Date,
  to: Date,
): DaylightMoonWindow[] {
  const observer = new Observer(origin.lat, origin.lon, 0);
  const result: DaylightMoonWindow[] = [];
  for (let t = Date.parse(from.toISOString().slice(0, 10) + 'T00:00:00Z'); ; t += DAY) {
    const dayStart = t;
    const dayEnd = t + DAY;
    if (dayStart >= to.getTime()) break;
    const start = Math.max(dayStart, from.getTime());
    const end = Math.min(dayEnd, to.getTime());
    if (start >= end) continue;
    const sunUp = upIntervals(Body.Sun, observer, start, end);
    for (const sun of sunUp) {
      for (const moon of upIntervals(Body.Moon, observer, start, end)) {
        const overlap = intersect(sun, moon);
        if (overlap) filterWindow(observer, overlap.start, overlap.end, 0, result);
      }
    }
  }
  return result;
}
