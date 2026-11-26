import {
  AstroTime,
  Body,
  EclipseKind,
  EquatorFromVector,
  GeoVector,
  Horizon,
  NextGlobalSolarEclipse,
  NextLunarEclipse,
  NextLocalSolarEclipse,
  Observer,
  SearchGlobalSolarEclipse,
  SearchLunarEclipse,
  SearchLocalSolarEclipse,
} from 'astronomy-engine';
import type { GeoLocation } from './moon';

export type EclipseType =
  | 'solar-total'
  | 'solar-annular'
  | 'solar-partial'
  | 'lunar-total'
  | 'lunar-partial'
  | 'lunar-penumbral';

export interface EclipseEvent {
  type: EclipseType;
  /** ISO 8601 UTC timestamp of the eclipse peak (mid-eclipse) */
  at: string;
  /** True if at least part of the eclipse is visible from the given location */
  visible: boolean;
}

const HOUR = 3_600_000;
const STEP = 15 * 60_000;

function observerFor(origin: GeoLocation): Observer {
  return new Observer(origin.lat, origin.lon, 0);
}

/** Topocentric altitude (deg) of the Moon at `time` for `observer`. */
function moonAltitude(time: AstroTime, observer: Observer): number {
  const vec = EquatorFromVector(GeoVector(Body.Moon, time, false));
  return Horizon(time, observer, vec.ra, vec.dec, 'normal').altitude;
}

/**
 * Scans peak ± 3 h in 15-minute steps; a lunar eclipse is visible from the
 * location if the Moon is above the horizon at any scanned moment.
 */
function lunarVisible(peak: AstroTime, observer: Observer): boolean {
  const start = peak.date.getTime() - 3 * HOUR;
  const end = peak.date.getTime() + 3 * HOUR;
  for (let t = start; t <= end; t += STEP) {
    if (moonAltitude(new AstroTime(new Date(t)), observer) > 0) return true;
  }
  return false;
}

/**
 * A global solar eclipse is visible from the location if the local
 * (topocentric) search finds an eclipse at (roughly) the same moment and the
 * Sun is above the horizon at any point of the local partial phase.
 */
function solarVisible(globalPeak: AstroTime, observer: Observer): boolean {
  const local = SearchLocalSolarEclipse(
    new AstroTime(new Date(globalPeak.date.getTime() - 6 * HOUR)),
    observer,
  );
  const diff = Math.abs(local.peak.time.date.getTime() - globalPeak.date.getTime());
  if (diff > 6 * HOUR) return false;
  if (local.obscuration <= 0) return false;
  return (
    local.partial_begin.altitude > 0 ||
    local.peak.altitude > 0 ||
    local.partial_end.altitude > 0
  );
}

/**
 * Finds solar and lunar eclipses whose peak falls in [from, to].
 * Events are worldwide; `visible` is computed for `origin`.
 */
export function getEclipses(origin: GeoLocation, from: Date, to: Date): EclipseEvent[] {
  const observer = observerFor(origin);
  const events: EclipseEvent[] = [];
  const start = new AstroTime(from);

  // Lunar (global) eclipses
  let lunar = SearchLunarEclipse(start);
  while (lunar.peak.date <= to) {
    events.push({
      type: `lunar-${lunar.kind}` as EclipseType,
      at: lunar.peak.date.toISOString(),
      visible: lunarVisible(lunar.peak, observer),
    });
    lunar = NextLunarEclipse(lunar.peak);
  }

  // Solar (global) eclipses
  let solar = SearchGlobalSolarEclipse(start);
  while (solar.peak.date <= to) {
    events.push({
      type: `solar-${solar.kind}` as EclipseType,
      at: solar.peak.date.toISOString(),
      visible: solarVisible(solar.peak, observer),
    });
    solar = NextGlobalSolarEclipse(solar.peak);
  }

  return events.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
}
