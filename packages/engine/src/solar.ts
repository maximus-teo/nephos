import { AstroTime, SearchSunLongitude } from 'astronomy-engine';
import type { GeoLocation } from './moon.js';

export type SolarEventType =
  | 'vernal-equinox'
  | 'summer-solstice'
  | 'autumnal-equinox'
  | 'winter-solstice';

export interface SolarEvent {
  type: SolarEventType;
  /** ISO 8601 UTC timestamp of the event instant */
  at: string;
}

/**
 * Target Sun ecliptic longitudes (deg) and the event at each:
 * 0 = vernal equinox, 90 = summer solstice, 180 = autumnal equinox,
 * 270 = winter solstice.
 */
const TARGETS = [
  [0, 'vernal-equinox'],
  [90, 'summer-solstice'],
  [180, 'autumnal-equinox'],
  [270, 'winter-solstice'],
] as const;

const DAY = 86_400_000;
// SearchSunLongitude needs a window "within a few days" that straddles the
// event, so we walk in 2-day steps probing a 3-day window (step < window,
// hence no event can slip between probes).
const STEP_DAYS = 2;
const SEARCH_DAYS = 3;

/**
 * Finds equinoxes and solstices (Sun at ecliptic longitude 0/90/180/270)
 * in [from, to] (inclusive). Same worldwide; `origin` is accepted for
 * interface uniformity, matching getMoonPhases.
 */
export function getSolarEvents(origin: GeoLocation, from: Date, to: Date): SolarEvent[] {
  void origin;
  const events: SolarEvent[] = [];

  for (const [targetLon, type] of TARGETS) {
    let cursor: AstroTime = new AstroTime(from);
    while (cursor.date <= to) {
      const t = SearchSunLongitude(targetLon, cursor, SEARCH_DAYS);
      if (!t) {
        cursor = new AstroTime(new Date(cursor.date.getTime() + STEP_DAYS * DAY));
        continue;
      }
      if (t.date > to) break;
      if (t.date >= from) events.push({ type, at: t.date.toISOString() });
      // Advance past the found instant: searching again from the event
      // itself would return it again.
      cursor = new AstroTime(new Date(t.date.getTime() + 3600_000));
    }
  }

  return events.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
}
