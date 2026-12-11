import type { FastifyInstance } from 'fastify';
import { getAllMoonEvents } from '@nephos/engine';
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

    const sunset: SunsetScore[] = [];
    for (const day of nextDaysUtc(Math.min(days, SUNSET_DAYS_CAP))) {
      // sequential: gentle on the free-tier quota; cached after first hit
      sunset.push(await getSunsetHue(day, lat, lon));
    }

    return {
      events,
      sunset,
      sunsetHueConfigured: sunsetHueConfigured(),
      generatedAt: now.toISOString(),
    };
  });
}
