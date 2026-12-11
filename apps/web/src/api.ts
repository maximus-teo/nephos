export interface SkyResponse {
  date: string | null;
  sunrise: string | null;
  sunset: string | null;
  tempMaxC: number | null;
  tempMinC: number | null;
  precipMm: number | null;
  timezone: string | null;
  aqi: number | null;
  sunsetScore: number | null;
  sunriseScore: number | null;
  sunsetHueConfigured: boolean;
  weatherAvailable: boolean;
  aqiAvailable: boolean;
}

export interface MoonEventOut {
  type: string;
  at: string;
  distanceKm?: number;
  supermoon?: boolean;
  micromoon?: boolean;
  blueMoon?: boolean;
  harvestMoon?: boolean;
  name?: string;
  visible?: boolean;
}

export interface SunsetScoreOut {
  date: string;
  sunsetScore: number | null;
  sunriseScore: number | null;
  sunsetTime: string | null;
  sunriseTime: string | null;
}

export interface DaylightMoonOut {
  date: string;
  from: string;
  to: string;
  moonAltDeg: number;
  sunDistanceDeg: number;
  illumFraction: number;
}

export interface EventsResponse {
  events: MoonEventOut[];
  sunset: SunsetScoreOut[];
  /** Windows when both Sun and Moon are up for the location */
  daylightMoon: DaylightMoonOut[];
  /** IANA zone of the chosen location (e.g. "Europe/Warsaw"), or null when unavailable */
  timezone: string | null;
  sunsetHueConfigured: boolean;
  generatedAt: string;
}

export interface GeoLocation {
  lat: number;
  lon: number;
}

export interface GeocodeResult {
  name: string;
  admin1: string | null;
  country: string | null;
  lat: number;
  lon: number;
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // keep the HTTP status message
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export function fetchSky(lat: number, lon: number): Promise<SkyResponse> {
  return getJson<SkyResponse>(`/api/sky?lat=${lat}&lon=${lon}`);
}

export function fetchEvents(lat: number, lon: number, days = 30): Promise<EventsResponse> {
  return getJson<EventsResponse>(`/api/events?lat=${lat}&lon=${lon}&days=${days}`);
}

export function fetchGeocode(q: string): Promise<{ results: GeocodeResult[] }> {
  return getJson<{ results: GeocodeResult[] }>(`/api/geocode?q=${encodeURIComponent(q)}`);
}
