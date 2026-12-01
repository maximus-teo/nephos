import type { FastifyInstance } from 'fastify';
import { getOpenMeteoDaily, getAirQuality } from '../lib/providers/openmeteo.js';
import { getSunsetHue, sunsetHueConfigured } from '../lib/providers/sunsethue.js';
import { getLocalSunset } from '../lib/providers/sunsetlocal.js';
import { parseLocation } from './params.js';

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

type SunsetScores = { sunsetScore: number | null; sunriseScore: number | null };
type ScoreSource = 'sunsethue' | 'local' | 'unavailable';

/** Pick a score provider by key and normalize its result to scores + source. */
async function fetchScores(day: string, lat: number, lon: number): Promise<SunsetScores & { scoreSource: ScoreSource }> {
  if (sunsetHueConfigured()) {
    const s = await getSunsetHue(day, lat, lon);
    return {
      sunsetScore: s.sunsetScore,
      sunriseScore: s.sunriseScore,
      scoreSource: s.sunsetScore === null && s.sunriseScore === null ? 'unavailable' : 'sunsethue',
    };
  }
  const s = await getLocalSunset(day, lat, lon);
  return {
    sunsetScore: s.sunsetScore,
    sunriseScore: s.sunriseScore,
    scoreSource: s.source,
  };
}

export function skyRoute(app: FastifyInstance): void {
  app.get('/sky', async (req, reply) => {
    const parsed = parseLocation(req.query as Record<string, unknown>, false);
    if (!parsed.ok) return reply.status(400).send({ error: parsed.error });
    const { lat, lon } = parsed.value;

    // Fetch independently so one provider's outage degrades only its own
    // fields (null) instead of taking the whole card down. 502 only when
    // both weather providers fail and there is nothing to show.
    const [weatherRes, aqiRes, sunset] = await Promise.all([
      getOpenMeteoDaily(lat, lon).then(v => ({ ok: true as const, value: v }), e => ({
        ok: false as const,
        error: String(e),
      })),
      getAirQuality(lat, lon).then(v => ({ ok: true as const, value: v }), e => ({
        ok: false as const,
        error: String(e),
      })),
      fetchScores(todayUtc(), lat, lon),
    ]);

    if (!weatherRes.ok && !aqiRes.ok) {
      req.log.error({ weather: weatherRes.error, aqi: aqiRes.error }, 'all weather providers failed');
      return reply.status(502).send({ error: 'weather providers failed' });
    }
    if (!weatherRes.ok) req.log.error({ msg: 'forecast provider failed', err: weatherRes.error });
    if (!aqiRes.ok) req.log.error({ msg: 'air quality provider failed', err: aqiRes.error });

    return {
      date: weatherRes.ok ? weatherRes.value.date : null,
      sunrise: weatherRes.ok ? weatherRes.value.sunrise : null,
      sunset: weatherRes.ok ? weatherRes.value.sunset : null,
      tempMaxC: weatherRes.ok ? weatherRes.value.tempMaxC : null,
      tempMinC: weatherRes.ok ? weatherRes.value.tempMinC : null,
      precipMm: weatherRes.ok ? weatherRes.value.precipMm : null,
      timezone: weatherRes.ok ? weatherRes.value.timezone : null,
      aqi: aqiRes.ok ? aqiRes.value : null,
      sunsetScore: sunset.sunsetScore,
      sunriseScore: sunset.sunriseScore,
      scoreSource: sunset.scoreSource,
      sunsetHueConfigured: sunsetHueConfigured(),
      weatherAvailable: weatherRes.ok,
      aqiAvailable: aqiRes.ok,
    };
  });
}
