import { makeCache } from '../cache.js';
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

const cache = makeCache<SunsetScore>(key => {
  // key: "<date>:<lat>,<lon>"; future/today predictions are less stable
  const date = key.slice(0, 10);
  return date >= todayUtc() ? SIX_HOURS_MS : DAY_MS;
});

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

interface SunsetHueDay {
  sunset?: { score: number; time: string } | null;
  sunrise?: { score: number; time: string } | null;
}

/**
 * Sunset/sunrise color prediction for one UTC date. Resolves (never rejects)
 * with null scores when the key is missing or the provider fails.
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

  try {
    const url = `${BASE_URL}/?format=json&key=${apiKey}&d=${day}&lat=${lat}&lon=${lon}`;
    (globalThis as Record<string, unknown>).__sunsethueFetchCount =
      ((globalThis as Record<string, unknown>).__sunsethueFetchCount as number | undefined ?? 0) + 1;
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) {
      // do not cache provider errors: retry next request
      return empty;
    }
    const data = (await res.json()) as SunsetHueDay;
    const out: SunsetScore = {
      date: day,
      sunsetScore: data.sunset?.score ?? null,
      sunriseScore: data.sunrise?.score ?? null,
      sunsetTime: data.sunset?.time ?? null,
      sunriseTime: data.sunrise?.time ?? null,
    };
    cache.set(key, out);
    return out;
  } catch {
    return empty;
  }
}
