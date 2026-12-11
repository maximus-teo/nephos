import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';

const openMeteoMocks = vi.hoisted(() => ({
  getLocationTimezone: vi.fn(async () => 'Europe/Warsaw'),
}));

vi.mock('../src/lib/providers/openmeteo.js', () => ({
  getOpenMeteoDaily: vi.fn(async () => {
    throw new Error('openmeteo down');
  }),
  getAirQuality: vi.fn(async () => 42),
  getLocationTimezone: openMeteoMocks.getLocationTimezone,
}));

import { buildApp } from '../src/app';

describe('API', () => {
  let app: ReturnType<typeof buildApp>;

  beforeAll(async () => {
    app = buildApp();
    await app.ready();
  });
  afterAll(async () => app.close());
  beforeEach(() => {
    openMeteoMocks.getLocationTimezone.mockClear();
    openMeteoMocks.getLocationTimezone.mockResolvedValue('Europe/Warsaw');
  });

  it('GET /events returns engine events + sunset array + city timezone; keyless → null scores, 200', async () => {
    delete process.env.SUNSETHUE_API_KEY;
    const res = await app.inject({ method: 'GET', url: '/events?lat=52.23&lon=21&days=7' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Array.isArray(body.events)).toBe(true);
    for (const e of body.events) {
      expect(typeof e.at).toBe('string');
      expect(new Date(e.at).toString()).not.toBe('Invalid Date');
    }
    // `days` drives moon events, but SunsetHue calls are capped at 3 days
    expect(body.sunset).toHaveLength(3);
    for (const s of body.sunset) expect(s.sunsetScore).toBeNull();
    expect(body.sunsetHueConfigured).toBe(false);
    expect(body.timezone).toBe('Europe/Warsaw');
    expect(Array.isArray(body.daylightMoon)).toBe(true);
    for (const w of body.daylightMoon) {
      expect(typeof w.date).toBe('string');
      expect(new Date(w.from).toString()).not.toBe('Invalid Date');
      expect(Date.parse(w.to)).toBeGreaterThan(Date.parse(w.from));
    }
  });

  it('GET /events degrades to timezone:null (still 200) when the timezone lookup fails', async () => {
    openMeteoMocks.getLocationTimezone.mockRejectedValueOnce(new Error('tz down'));
    const res = await app.inject({ method: 'GET', url: '/events?lat=52.23&lon=21&days=7' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.timezone).toBeNull();
    expect(Array.isArray(body.events)).toBe(true);
  });

  it('GET /events rejects lat=99, lon=abc, days=999, days=x with 400', async () => {
    for (const url of [
      '/events?lat=99&lon=21',
      '/events?lat=52&lon=abc',
      '/events?lat=52&lon=21&days=999',
      '/events?lat=52&lon=21&days=x',
    ]) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(400);
      expect(res.json().error).toBeTruthy();
    }
  });

  it('GET /events: days=31 → 400, days=30 → 200, days=90 boundary → 200', async () => {
    expect((await app.inject({ url: '/events?lat=52&lon=21&days=31' })).statusCode).toBe(400);
    expect((await app.inject({ url: '/events?lat=52&lon=21&days=30' })).statusCode).toBe(200);
    expect((await app.inject({ url: '/events?lat=90&lon=180' })).statusCode).toBe(200);
  });

  it('GET /sky degrades to 200 with null weather when the forecast provider fails but AQI works', async () => {
    const res = await app.inject({ method: 'GET', url: '/sky?lat=52.23&lon=21' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.tempMaxC).toBeNull();
    expect(body.aqi).toBe(42);
    expect(body.weatherAvailable).toBe(false);
    expect(body.aqiAvailable).toBe(true);
  });

  it('GET /sky rejects bad params with 400', async () => {
    const res = await app.inject({ method: 'GET', url: '/sky?lat=999&lon=21' });
    expect(res.statusCode).toBe(400);
  });
});
