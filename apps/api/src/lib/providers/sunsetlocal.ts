import { getGoldenHourMinutes, getSunEventTimes, scoreSunset } from '@nephos/engine';
import { makeCache } from '../cache.js';
import '../../config.js'; // loads apps/api/.env as a side effect

export interface LocalSunset {
  sunsetScore: number | null;
  sunriseScore: number | null;
  source: 'local' | 'unavailable';
}

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const SIX_HOURS_MS = 6 * 3_600_000;
// Open-Meteo caps daily forecasts at ~7 days out; an 8-day window covers
// today + 7, and each requested day anchors its own window (cached per day).
const FORECAST_SPAN_DAYS = 8;

const cache = makeCache<LocalSunset>(() => SIX_HOURS_MS);

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Test-only: reset cache. */
export function __resetLocalSunsetForTests(): void {
  cache.clear();
}

interface OpenMeteoHourly {
  time: string[];
  cloud_cover_low: number[];
  cloud_cover_mid: number[];
  cloud_cover_high: number[];
  relativehumidity_2m: number[];
}

/**
 * Local sunset/sunrise quality score for one UTC day, from Open-Meteo
 * layered cloud + surface humidity + engine-computed golden-hour duration.
 * Resolves (never rejects) with null scores + `source: 'unavailable'` on
 * any failure — same degradation contract as the SunsetHue keyless path.
 */
export async function getLocalSunset(day: string, lat: number, lon: number): Promise<LocalSunset> {
  const key = `${day}:${round2(lat)},${round2(lon)}`;
  const hit = cache.get(key);
  if (hit) return hit;

  try {
    const end = new Date(`${day}T00:00:00Z`).getTime() + (FORECAST_SPAN_DAYS - 1) * 86_400_000;
    const url =
      `${FORECAST_URL}?latitude=${lat}&longitude=${lon}` +
      '&hourly=cloud_cover_low,cloud_cover_mid,cloud_cover_high,relativehumidity_2m' +
      `&timezone=auto&start_date=${day}&end_date=${new Date(end).toISOString().slice(0, 10)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) {
      // do not cache provider errors: retry next request
      return unavailable();
    }
    const data = (await res.json()) as { utc_offset_seconds?: number; hourly: OpenMeteoHourly };
    const out = scoreDay(day, lat, lon, data.hourly, data.utc_offset_seconds ?? 0);
    if (out.source === 'local') cache.set(key, out);
    return out;
  } catch {
    return unavailable();
  }
}

function unavailable(): LocalSunset {
  return { sunsetScore: null, sunriseScore: null, source: 'unavailable' };
}

function scoreDay(
  day: string,
  lat: number,
  lon: number,
  hourly: OpenMeteoHourly,
  utcOffsetSeconds: number,
): LocalSunset {
  const date = new Date(`${day}T00:00:00Z`);
  const events = getSunEventTimes({ lat, lon }, date);
  const golden = getGoldenHourMinutes({ lat, lon }, date);
  // timezone=auto → `time` values are local wall-clock "YYYY-MM-DDTHH:MM";
  // shift the UTC event time by the returned offset and match local date+hour.
  const localStamp = (t: Date): string => {
    const local = new Date(t.getTime() + utcOffsetSeconds * 1000);
    return `${local.toISOString().slice(0, 10)}T${String(local.getUTCHours()).padStart(2, '0')}`;
  };
  const idxOf = (t: Date | null) => (t ? hourly.time.findIndex(s => s.startsWith(localStamp(t))) : -1);

  return {
    sunsetScore: scoreAt(hourly, idxOf(events.sunset), golden.sunsetMin),
    sunriseScore: scoreAt(hourly, idxOf(events.sunrise), golden.sunriseMin),
    source: 'local',
  };
}

function scoreAt(hourly: OpenMeteoHourly, idx: number, goldenMinutes: number | null): number | null {
  if (idx < 0 || goldenMinutes === null || !Number.isFinite(goldenMinutes)) return null;
  return scoreSunset({
    high: (hourly.cloud_cover_high[idx] ?? 0) / 100,
    mid: (hourly.cloud_cover_mid[idx] ?? 0) / 100,
    low: (hourly.cloud_cover_low[idx] ?? 0) / 100,
    humidity: (hourly.relativehumidity_2m[idx] ?? 50) / 100,
    goldenMinutes,
  });
}
