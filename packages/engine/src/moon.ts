import { AstroTime, SearchMoonPhase, GeoMoonState, KM_PER_AU } from 'astronomy-engine';

export type GeoLocation = { lat: number; lon: number };

export type MoonEventType = 'full-moon' | 'new-moon';

export interface MoonEvent {
  type: MoonEventType;
  /** ISO 8601 UTC timestamp of the phase instant */
  at: string;
  /** Earth-Moon center distance in km at the phase instant */
  distanceKm: number;
}

/**
 * Finds full and new moons in [from, to] (inclusive).
 * Moon phases are instants in time, the same worldwide; `origin` is
 * accepted for interface uniformity and future local-visibility use.
 */
export function getMoonPhases(origin: GeoLocation, from: Date, to: Date): MoonEvent[] {
  void origin;
  const events: MoonEvent[] = [];
  const fromJD = new AstroTime(from);
  const windowDays = 40;

  // Library convention (see SearchMoonPhase docs): 0 = new moon, 180 = full moon.
  for (const [targetLon, type] of [[0, 'new-moon'], [180, 'full-moon']] as const) {
    let cursor: AstroTime = fromJD;
    // Walk successive phases until we leave the window.
    for (let i = 0; i < 8; i++) {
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
