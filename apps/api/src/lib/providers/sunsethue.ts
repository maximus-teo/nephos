import { fileURLToPath } from 'node:url';
import { makeFileCache } from '../fileCache.js';
import '../../config.js'; // loads apps/api/.env as a side effect

export interface SunsetScore {
  date: string;
  sunsetScore: number | null;
  sunriseScore: number | null;
  sunsetTime: string | null;
  sunriseTime: string | null;
}

const BASE_URL = 'https://api.sunsethue.com';
const DAY_MS = 24 * 3_600_000;
const SIX_HOURS_MS = 6 * 3_600_000;

const cache = makeFileCache<SunsetScore>(
  key => {
    // key: "<date>:<lat>,<lon>"; future/today predictions are less stable
    const date = key.slice(0, 10);
    return date >= todayUtc() ? SIX_HOURS_MS : DAY_MS;
  },
  fileURLToPath(new URL('../../../data/sunsethue-cache.json', import.meta.url)),
);

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** True iff a SunsetHue API key is configured. */
export function sunsetHueConfigured(): boolean {
  return Boolean(process.env.SUNSETHUE_API_KEY);
}

/** Test-only: reset cache and fetch counter. */
export function __resetForTests(): void {
  (globalThis as Record<string, unknown>).__sunsethueFetchCount = 0;
  cache.clear();
}

interface SunsetHueEventData {
  quality?: number | null; // 0..1
  time?: string | null;
}

interface SunsetHueEventResponse {
  data?: SunsetHueEventData | null;
}

/** 0..100 percentage score, or null when the event (or its quality) is missing. */
function score(event: SunsetHueEventData | null): number | null {
  if (event === null || event.quality === null || event.quality === undefined) return null;
  return Math.round(event.quality * 100);
}

/**
 * Sunset/sunrise color prediction for one UTC date. Resolves (never rejects)
 * with null scores when the key is missing or the provider fails.
 *
 * The current SunsetHue API exposes one `/event` call per date+event type,
 * authenticated via the `x-api-key` header; quality is 0..1 and is scaled
 * to a 0..100 percentage for the UI.
 */
export async function getSunsetHue(day: string, lat: number, lon: number): Promise<SunsetScore> {
  const key = `${day}:${round2(lat)},${round2(lon)}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const empty: SunsetScore = {
    date: day,
    sunsetScore: null,
    sunriseScore: null,
    sunsetTime: null,
    sunriseTime: null,
  };

  const apiKey = process.env.SUNSETHUE_API_KEY;
  if (!apiKey) {
    cache.set(key, empty);
    return empty;
  }

  const events = await Promise.all([
    fetchEvent('sunset', day, lat, lon, apiKey),
    fetchEvent('sunrise', day, lat, lon, apiKey),
  ]);

  const [sunset, sunrise] = events;
  if (sunset === null && sunrise === null) {
    // do not cache provider errors: retry next request
    return empty;
  }

  const out: SunsetScore = {
    date: day,
    sunsetScore: score(sunset),
    sunriseScore: score(sunrise),
    sunsetTime: sunset?.time ?? null,
    sunriseTime: sunrise?.time ?? null,
  };
  cache.set(key, out);
  return out;
}

/** One `/event` call; resolves to null (never rejects) on provider failure. */
async function fetchEvent(
  type: 'sunset' | 'sunrise',
  day: string,
  lat: number,
  lon: number,
  apiKey: string,
): Promise<SunsetHueEventData | null> {
  try {
    const url = `${BASE_URL}/event?latitude=${lat}&longitude=${lon}&date=${day}&type=${type}&forecast=true`;
    (globalThis as Record<string, unknown>).__sunsethueFetchCount =
      ((globalThis as Record<string, unknown>).__sunsethueFetchCount as number | undefined ?? 0) + 1;
    const res = await fetch(url, {
      headers: { 'x-api-key': apiKey },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as SunsetHueEventResponse;
    return data.data ?? null;
  } catch {
    return null;
  }
}
