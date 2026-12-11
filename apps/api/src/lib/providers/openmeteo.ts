import { fileURLToPath } from 'node:url';
import { makeFileCache } from '../fileCache.js';

export interface OpenMeteoDaily {
  date: string;
  tempMaxC: number;
  tempMinC: number;
  precipMm: number;
  sunrise: string;
  sunset: string;
  timezone: string;
}

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const AQ_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';

const forecastCache = makeFileCache<OpenMeteoDaily>(
  () => 30 * 60_000,
  fileURLToPath(new URL('../../../data/openmeteo-forecast-cache.json', import.meta.url)),
);
const aqCache = makeFileCache<number>(
  () => 30 * 60_000,
  fileURLToPath(new URL('../../../data/openmeteo-aq-cache.json', import.meta.url)),
);

const THIRTY_DAYS_MS = 30 * 86_400_000;

const tzCache = makeFileCache<string>(
  // Timezone boundaries effectively never change; cache for a month.
  () => THIRTY_DAYS_MS,
  fileURLToPath(new URL('../../../data/openmeteo-timezone-cache.json', import.meta.url)),
);

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

const RETRY_DELAY_MS = 800;

/**
 * Fetch JSON with a single retry for transient upstream failures. The
 * Open-Meteo free tier intermittently returns 503 ("overloaded") or 429.
 * 4xx responses are not retried. After a failed retry we throw so callers
 * can map the error to a 502.
 */
async function fetchJson(url: string): Promise<unknown> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    } catch (err) {
      if (attempt > 1) throw err;
      await sleep(RETRY_DELAY_MS);
      continue;
    }
    if (res.ok) return (await res.json()) as unknown;
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt > 1) {
      throw new Error(`openmeteo failed: HTTP ${res.status}`);
    }
    await sleep(RETRY_DELAY_MS);
  }
  throw new Error('openmeteo failed');
}

/** Today's daily forecast for the location, in the location's timezone. */
export async function getOpenMeteoDaily(lat: number, lon: number): Promise<OpenMeteoDaily> {
  const key = `daily:${round2(lat)},${round2(lon)}`;
  const hit = forecastCache.get(key);
  if (hit) return hit;

  const url =
    `${FORECAST_URL}?latitude=${lat}&longitude=${lon}` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,sunrise,sunset` +
    `&timezone=auto&forecast_days=1`;
  const data = (await fetchJson(url)) as {
    timezone: string;
    daily: {
      time: string[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
      precipitation_sum: (number | null)[];
      sunrise: string[];
      sunset: string[];
    };
  };
  const d = data.daily;
  const out: OpenMeteoDaily = {
    date: d.time[0],
    tempMaxC: d.temperature_2m_max[0],
    tempMinC: d.temperature_2m_min[0],
    precipMm: d.precipitation_sum[0] ?? 0,
    sunrise: d.sunrise[0],
    sunset: d.sunset[0],
    timezone: data.timezone,
  };
  forecastCache.set(key, out);
  return out;
}

/** Test-only: clear all Open-Meteo caches between tests. */
export function __resetOpenMeteoForTests(): void {
  forecastCache.clear();
  aqCache.clear();
  tzCache.clear();
}

/**
 * IANA timezone (e.g. "Europe/Warsaw") of the location, via a minimal
 * Open-Meteo forecast call (no variables requested). Cached for 30 days.
 */
export async function getLocationTimezone(lat: number, lon: number): Promise<string> {
  const key = `tz:${round2(lat)},${round2(lon)}`;
  const hit = tzCache.get(key);
  if (hit) return hit;

  const url = `${FORECAST_URL}?latitude=${lat}&longitude=${lon}&timezone=auto`;
  const data = (await fetchJson(url)) as { timezone?: string };
  if (typeof data.timezone !== 'string' || !data.timezone) {
    throw new Error('openmeteo failed: no timezone in response');
  }
  tzCache.set(key, data.timezone);
  return data.timezone;
}

/** Current US AQI for the location. */
export async function getAirQuality(lat: number, lon: number): Promise<number> {
  const key = `aq:${round2(lat)},${round2(lon)}`;
  const hit = aqCache.get(key);
  if (hit) return hit;

  const url = `${AQ_URL}?latitude=${lat}&longitude=${lon}&current=us_aqi&timezone=auto`;
  const data = (await fetchJson(url)) as {
    current: { us_aqi: number | null };
  };
  const aqi = data.current.us_aqi;
  if (typeof aqi !== 'number') throw new Error('openmeteo failed: no AQI in response');
  aqCache.set(key, aqi);
  return aqi;
}
