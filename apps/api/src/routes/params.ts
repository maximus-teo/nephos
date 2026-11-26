export interface SkyParams {
  lat: number;
  lon: number;
}

export interface EventsParams extends SkyParams {
  days: number;
}

/**
 * Validates ?lat & ?lon (& ?days for events). Returns { ok: true, value } or
 * { ok: false, error } so routes can reply 400.
 */
export function parseLocation(
  query: Record<string, unknown>,
  wantDays: boolean,
): { ok: true; value: SkyParams | EventsParams } | { ok: false; error: string } {
  const lat = Number(query.lat);
  const lon = Number(query.lon);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) return { ok: false, error: 'bad lat' };
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) return { ok: false, error: 'bad lon' };

  if (!wantDays) return { ok: true, value: { lat, lon } };

  const daysRaw = query.days === undefined ? '30' : String(query.days);
  const days = Number(daysRaw);
  if (!Number.isInteger(days) || days < 1 || days > 30) {
    return { ok: false, error: 'bad days (must be an integer 1-30)' };
  }
  return { ok: true, value: { lat, lon, days } };
}
