import { getMoonPhases, type GeoLocation, type MoonEvent } from './moon.js';
import { getEclipses, type EclipseEvent } from './eclipse.js';
import { isSupermoon, isMicromoon } from './supermoon.js';
import { getSolarEvents, type SolarEvent } from './solar.js';
import { getPerigeeApogee, type PerigeeApogeeEvent } from './perigee.js';
import { getMeteorShowers, type MeteorShowerEvent } from './meteor.js';
import { blueMoonIndices, harvestMoonIndices } from './naming.js';

export type AnyMoonEvent =
  | (MoonEvent & {
      supermoon?: boolean;
      micromoon?: boolean;
      blueMoon?: boolean;
      harvestMoon?: boolean;
    })
  | PerigeeApogeeEvent
  | SolarEvent
  | MeteorShowerEvent
  | EclipseEvent;

const DAY = 86_400_000;

/**
 * All moon/sun-related events in [from, to], sorted by `at`:
 * - moon phases (new/first quarter/full/last quarter) with supermoon,
 *   micromoon, blue moon and harvest moon annotations
 * - perigees and apogees
 * - equinoxes and solstices
 * - meteor shower peaks
 * - solar and lunar eclipses
 *
 * Phase/solar sources are computed over a ±35-day extended window so the
 * annotations (which look at neighbours and equinoxes) stay meaningful at
 * the window edges; only [from, to] events are returned.
 */
export function getAllMoonEvents(origin: GeoLocation, from: Date, to: Date): AnyMoonEvent[] {
  const extendedFrom = new Date(from.getTime() - 35 * DAY);
  const extendedTo = new Date(to.getTime() + 35 * DAY);
  const allPhases = getMoonPhases(origin, extendedFrom, extendedTo);
  const superIndices = isSupermoon(allPhases);
  const microIndices = isMicromoon(allPhases);
  const blueIndices = blueMoonIndices(allPhases);
  const allSolar = getSolarEvents(origin, extendedFrom, extendedTo);
  const equinoxes = allSolar
    .filter((e) => e.type === 'autumnal-equinox')
    .map((e) => e.at);
  const harvestIndices = harvestMoonIndices(allPhases, equinoxes);

  const fromIso = from.toISOString();
  const toIso = to.toISOString();
  const phases: AnyMoonEvent[] = [];
  allPhases.forEach((e, index) => {
    if (e.at < fromIso || e.at > toIso) return;
    phases.push({
      ...e,
      ...(superIndices.has(index) ? { supermoon: true } : {}),
      ...(microIndices.has(index) ? { micromoon: true } : {}),
      ...(blueIndices.has(index) ? { blueMoon: true } : {}),
      ...(harvestIndices.has(index) ? { harvestMoon: true } : {}),
    });
  });

  const solar: AnyMoonEvent[] = allSolar.filter((e) => e.at >= fromIso && e.at <= toIso);
  const rest: AnyMoonEvent[] = [
    ...solar,
    ...getPerigeeApogee(origin, from, to),
    ...getMeteorShowers(from, to),
    ...getEclipses(origin, from, to),
  ];

  return [...phases, ...rest].sort(
    (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
  );
}
