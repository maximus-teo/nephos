import { makeCache } from '../cache.js';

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

const forecastCache = makeCache<OpenMeteoDaily>(() => 30 * 60_000);
const aqCache = makeCache<number>(() => 30 * 60_000);

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`openmeteo failed: HTTP ${res.status}`);
  return (await res.json()) as unknown;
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
