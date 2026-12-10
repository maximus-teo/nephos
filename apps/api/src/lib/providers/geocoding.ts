import { fileURLToPath } from 'node:url';
import { makeFileCache } from '../fileCache.js';

export interface GeocodeMatch {
  name: string;
  admin1: string | null;
  country: string | null;
  lat: number;
  lon: number;
}

const BASE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const THIRTY_DAYS_MS = 30 * 86_400_000;

const cache = makeFileCache<GeocodeMatch[]>(
  () => THIRTY_DAYS_MS,
  fileURLToPath(new URL('../../../data/geocode-cache.json', import.meta.url)),
);

interface GeocodeResponse {
  results?: Array<{
    name: string;
    admin1?: string | null;
    country?: string | null;
    latitude: number;
    longitude: number;
  }>;
}

/** Test-only: clear the geocode cache between tests. */
export function __resetGeocodeForTests(): void {
  cache.clear();
}

/**
 * Resolves a place name to ranked matches via the keyless Open-Meteo
 * geocoding API. Throws when the provider fails; the caller maps that to a
 * 502.
 */
export async function geocode(q: string): Promise<GeocodeMatch[]> {
  const key = `geo:${q.trim().toLowerCase()}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const url = `${BASE_URL}?name=${encodeURIComponent(q)}&count=5&language=en&format=json`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`geocoding failed: HTTP ${res.status}`);

  const data = (await res.json()) as GeocodeResponse;
  const out: GeocodeMatch[] = (data.results ?? []).map(r => ({
    name: r.name,
    admin1: r.admin1 ?? null,
    country: r.country ?? null,
    lat: r.latitude,
    lon: r.longitude,
  }));
  cache.set(key, out);
  return out;
}
