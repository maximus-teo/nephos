import type { MoonEvent } from './moon.js';

/**
 * A "supermoon" is a full moon close to perigee. We use a fixed distance
 * threshold (362 000 km Earth-Moon center distance) rather than a percentile
 * of a sample window: with only ~3 full moons per 30-day window a percentile
 * rule is statistically meaningless and would flag ordinary full moons.
 */
export const SUPERMOON_MAX_DISTANCE_KM = 362_000;

/**
 * Indices (into `events`) of full moons closer than SUPERMOON_MAX_DISTANCE_KM.
 */
export function isSupermoon(events: MoonEvent[]): Set<number> {
  const result = new Set<number>();
  events.forEach((e, index) => {
    if (e.type === 'full-moon' && e.distanceKm < SUPERMOON_MAX_DISTANCE_KM) {
      result.add(index);
    }
  });
  return result;
}
