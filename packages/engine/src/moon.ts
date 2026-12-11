import { AstroTime, SearchMoonPhase, GeoMoonState, KM_PER_AU } from 'astronomy-engine';

export type GeoLocation = { lat: number; lon: number };

export type MoonEventType =
  | 'new-moon'
  | 'first-quarter'
  | 'full-moon'
  | 'last-quarter';

export interface MoonEvent {
  type: MoonEventType;
  /** ISO 8601 UTC timestamp of the phase instant */
  at: string;
  /** Earth-Moon center distance in km at the phase instant */
  distanceKm: number;
}

/**
 * Finds the four principal moon phases in [from, to] (inclusive).
 * Moon phases are instants in time, the same worldwide; `origin` is
 * accepted for interface uniformity and future local-visibility use.
 */
export function getMoonPhases(origin: GeoLocation, from: Date, to: Date): MoonEvent[] {
  void origin;
  const events: MoonEvent[] = [];
  const fromJD = new AstroTime(from);
  const windowDays = 40;

  // Library convention (see SearchMoonPhase docs): 0 = new moon, 90 = first
  // quarter, 180 = full moon, 270 = last quarter (ecliptic elongation of the
  // Moon ahead of the Sun).
  const TARGETS = [
    [0, 'new-moon'],
    [90, 'first-quarter'],
    [180, 'full-moon'],
    [270, 'last-quarter'],
  ] as const;
  for (const [targetLon, type] of TARGETS) {
    let cursor: AstroTime = fromJD;
    // Walk successive phases until we leave the window. The cap is a safety
    // bound (16+ years of phases), not a window-size limit.
    for (let i = 0; i < 200; i++) {
      const t = SearchMoonPhase(targetLon, cursor, windowDays);
      if (!t) break;
      if (t.date > to) break;
      if (t.date >= from) {
        const state = GeoMoonState(t);
        events.push({
          type,
          at: t.date.toISOString(),
          distanceKm: Math.hypot(state.x, state.y, state.z) * KM_PER_AU,
        });
      }
      // Advance past the found instant: searching from the phase instant
      // itself returns that same phase again.
      cursor = new AstroTime(new Date(t.date.getTime() + 3600_000));
    }
  }

  return events.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
}
