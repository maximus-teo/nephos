import type { FastifyInstance } from 'fastify';
import { getOpenMeteoDaily, getAirQuality } from '../lib/providers/openmeteo.js';
import { getSunsetHue, sunsetHueConfigured } from '../lib/providers/sunsethue.js';
import { parseLocation } from './params.js';

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export function skyRoute(app: FastifyInstance): void {
  app.get('/sky', async (req, reply) => {
    const parsed = parseLocation(req.query as Record<string, unknown>, false);
    if (!parsed.ok) return reply.status(400).send({ error: parsed.error });
    const { lat, lon } = parsed.value;

    try {
      const [daily, aqi, sunset] = await Promise.all([
        getOpenMeteoDaily(lat, lon),
        getAirQuality(lat, lon),
        getSunsetHue(todayUtc(), lat, lon),
      ]);
      return {
        date: daily.date,
        sunrise: daily.sunrise,
        sunset: daily.sunset,
        tempMaxC: daily.tempMaxC,
        tempMinC: daily.tempMinC,
        precipMm: daily.precipMm,
        timezone: daily.timezone,
        aqi,
        sunsetScore: sunset.sunsetScore,
        sunriseScore: sunset.sunriseScore,
        sunsetHueConfigured: sunsetHueConfigured(),
      };
    } catch (err) {
      req.log.error(err);
      return reply.status(502).send({ error: 'weather provider failed' });
    }
  });
}
