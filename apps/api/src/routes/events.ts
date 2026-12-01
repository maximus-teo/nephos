import type { FastifyInstance } from 'fastify';
import { getAllMoonEvents } from '@nephos/engine';
import { getSunsetHue, sunsetHueConfigured, type SunsetScore } from '../lib/providers/sunsethue.js';
import { getLocalSunset, type LocalSunset } from '../lib/providers/sunsetlocal.js';
import { parseLocation } from './params.js';

const DAY_MS = 86_400_000;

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

    const sunsetHue = sunsetHueConfigured();
    const sunset: SunsetScore[] = [];
    let localSource: LocalSunset['source'] = 'local';
    for (const day of nextDaysUtc(days)) {
      // sequential: gentle on the free-tier quota; cached after first hit
      if (sunsetHue) {
        sunset.push(await getSunsetHue(day, lat, lon));
      } else {
        const s = await getLocalSunset(day, lat, lon);
        if (s.source === 'unavailable') localSource = 'unavailable';
        sunset.push({
          date: day,
          sunsetScore: s.sunsetScore,
          sunriseScore: s.sunriseScore,
          sunsetTime: null,
          sunriseTime: null,
        });
      }
    }

    const scoreSource: 'sunsethue' | 'local' | 'unavailable' = sunsetHue
      ? sunset.every(s => s.sunsetScore === null && s.sunriseScore === null)
        ? 'unavailable'
        : 'sunsethue'
      : localSource;

    return {
      events,
      sunset,
      scoreSource,
      sunsetHueConfigured: sunsetHue,
      generatedAt: now.toISOString(),
    };
  });
}
