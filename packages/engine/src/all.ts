import { getMoonPhases, type GeoLocation, type MoonEvent } from './moon.js';
import { getEclipses, type EclipseEvent } from './eclipse.js';
import { isSupermoon } from './supermoon.js';

export type AnyMoonEvent = (MoonEvent & { supermoon?: boolean }) | EclipseEvent;

const DAY = 86_400_000;

/**
 * All moon-related events (phases + eclipses) in [from, to], sorted by `at`.
 * Supermoon annotation is computed over a ±35-day extended window so the
 * distance sample is meaningful, but only [from, to] events are returned.
 */
export function getAllMoonEvents(origin: GeoLocation, from: Date, to: Date): AnyMoonEvent[] {
  const extendedFrom = new Date(from.getTime() - 35 * DAY);
  const extendedTo = new Date(to.getTime() + 35 * DAY);
  const allPhases = getMoonPhases(origin, extendedFrom, extendedTo);
  const superIndices = isSupermoon(allPhases);

  const phases: AnyMoonEvent[] = [];
  allPhases.forEach((e, index) => {
    if (e.at < from.toISOString() || e.at > to.toISOString()) return;
    phases.push(superIndices.has(index) ? { ...e, supermoon: true } : e);
  });

  const eclipses: AnyMoonEvent[] = getEclipses(origin, from, to);

  return [...phases, ...eclipses].sort(
    (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
  );
}
