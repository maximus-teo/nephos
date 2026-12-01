import { AstroTime, Body, Observer, SearchAltitude } from 'astronomy-engine';
import type { GeoLocation } from './moon.js';

/**
 * Duration of the "golden hour" around sunrise/sunset on a given day,
 * in minutes: time between the sun crossing the horizon (0°) and crossing
 * −6° (civil twilight) for each event.
 *
 * Returns `null` for an event that does not occur on that day (polar
 * midnight sun / polar night — e.g. the sun never drops to −6° in
 * Tromsø in mid-June).
 */
export function getGoldenHourMinutes(
  origin: GeoLocation,
  date: Date,
): { sunriseMin: number | null; sunsetMin: number | null } {
  const observer = new Observer(origin.lat, origin.lon, 0);
  // 00:00 UTC of the given day; a 2-day window covers the next
  // horizon crossing after local midnight of that day.
  const dayStart = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const from = new AstroTime(dayStart);

  const sunset = crossTimes(observer, from, -1);
  const sunrise = crossTimes(observer, from, +1);

  return {
    sunriseMin: diffMin(sunrise),
    sunsetMin: diffMin(sunset),
  };
}

/**
 * Horizon (0°) crossing times for sunrise/sunset on a given day, or null
 * when the event does not occur that day (polar cases). Shares the search
 * window of {@link getGoldenHourMinutes}.
 */
export function getSunEventTimes(
  origin: GeoLocation,
  date: Date,
): { sunrise: Date | null; sunset: Date | null } {
  const observer = new Observer(origin.lat, origin.lon, 0);
  const dayStart = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const from = new AstroTime(dayStart);

  return {
    sunrise: crossTimes(observer, from, +1)?.horizon.date ?? null,
    sunset: crossTimes(observer, from, -1)?.horizon.date ?? null,
  };
}

/** Sun crossing (direction +1 rising, −1 setting) at 0° and −6°, or null. */
function crossTimes(
  observer: Observer,
  from: AstroTime,
  direction: 1 | -1,
): { horizon: AstroTime; civil: AstroTime } | null {
  const horizon = SearchAltitude(Body.Sun, observer, direction, from, 2, 0);
  const civil = SearchAltitude(Body.Sun, observer, direction, from, 2, -6);
  if (!horizon || !civil) return null;
  return { horizon, civil };
}

function diffMin(crosses: { horizon: AstroTime; civil: AstroTime } | null): number | null {
  if (!crosses) return null;
  // For sunset (direction −1) the civil-twilight crossing comes after the
  // horizon crossing; for sunrise it comes before — so the raw difference
  // flips sign. Both events yield a positive duration.
  const ms = Math.abs(crosses.civil.date.getTime() - crosses.horizon.date.getTime());
  return ms / 60_000;
}
