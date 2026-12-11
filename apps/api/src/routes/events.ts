import type { FastifyInstance } from 'fastify';
import { getAllMoonEvents, getDaylightMoon } from '@nephos/engine';
import { getLocationTimezone } from '../lib/providers/openmeteo.js';
import { getSunsetHue, sunsetHueConfigured, type SunsetScore } from '../lib/providers/sunsethue.js';
import { parseLocation } from './params.js';

const DAY_MS = 86_400_000;
// SunsetHue only forecasts ~3 days ahead and the UI shows 3: cap the
// provider calls regardless of `days` (which still drives moon events).
const SUNSET_DAYS_CAP = 3;

function nextDaysUtc(count: number): string[] {
  const start = Date.now() - (Date.now() % DAY_MS); // start of today, UTC
  return Array.from({ length: count }, (_, i) =>
    new Date(start + i * DAY_MS).toISOString().slice(0, 10),
  );
}

export function eventsRoute(app: FastifyInstance): void {
  app.get('/events', async (req, reply) => {
    const parsed = parseLocation(req.query as Record<string, unknown>, true);
    if (!parsed.ok) return reply.status(400).send({ error: parsed.error });
    const { lat, lon, days } = parsed.value as { lat: number; lon: number; days: number };

    const now = new Date();
    const from = new Date(Date.now() - (Date.now() % DAY_MS));
    const to = new Date(from.getTime() + days * DAY_MS);
    const events = getAllMoonEvents({ lat, lon }, from, to);

    // IANA zone of the chosen location, so the UI can render event times
    // in that city's local time (DST-aware) instead of the viewer's.
    // Lookup failure degrades to null (UI falls back to UTC) and never
    // takes the locally-computed events down with it.
    let timezone: string | null = null;
    try {
      timezone = await getLocationTimezone(lat, lon);
    } catch (err) {
      req.log.error({ err: String(err) }, 'timezone lookup failed');
    }

    // When both Sun and Moon are up together (intervals, not points).
    // Computed locally like the events; a failure degrades to an empty list.
    let daylightMoon: ReturnType<typeof getDaylightMoon> = [];
    try {
      daylightMoon = getDaylightMoon({ lat, lon }, from, to);
    } catch (err) {
      req.log.error({ err: String(err) }, 'daylight moon computation failed');
    }

    const sunset: SunsetScore[] = [];
    for (const day of nextDaysUtc(Math.min(days, SUNSET_DAYS_CAP))) {
      // sequential: gentle on the free-tier quota; cached after first hit
      sunset.push(await getSunsetHue(day, lat, lon));
    }

    return {
      events,
      sunset,
      daylightMoon,
      timezone,
      sunsetHueConfigured: sunsetHueConfigured(),
      generatedAt: now.toISOString(),
    };
  });
}
