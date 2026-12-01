import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';

vi.mock('../src/lib/providers/openmeteo.js', () => ({
  getOpenMeteoDaily: vi.fn(async () => {
    throw new Error('openmeteo down');
  }),
  getAirQuality: vi.fn(async () => 42),
}));

vi.mock('../src/lib/providers/sunsetlocal.js', () => ({
  getLocalSunset: vi.fn(async () => ({ sunsetScore: 42, sunriseScore: 31, source: 'local' as const })),
  __resetLocalSunsetForTests: vi.fn(),
}));

vi.mock('../src/lib/providers/sunsethue.js', async () => {
  const actual = await vi.importActual<typeof import('../src/lib/providers/sunsethue.js')>(
    '../src/lib/providers/sunsethue.js',
  );
  return {
    ...actual,
    getSunsetHue: vi.fn(async () => ({
      date: '2026-01-01',
      sunsetScore: 88,
      sunriseScore: 77,
      sunsetTime: null,
      sunriseTime: null,
    })),
  };
});

import { buildApp } from '../src/app';

describe('API', () => {
  let app: ReturnType<typeof buildApp>;

  beforeAll(async () => {
    app = buildApp();
    await app.ready();
  });
  afterAll(async () => app.close());

  it('GET /events returns engine events + sunset array; keyless → local-model scores, 200', async () => {
    delete process.env.SUNSETHUE_API_KEY;
    const res = await app.inject({ method: 'GET', url: '/events?lat=52.23&lon=21&days=7' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Array.isArray(body.events)).toBe(true);
    for (const e of body.events) {
      expect(typeof e.at).toBe('string');
      expect(new Date(e.at).toString()).not.toBe('Invalid Date');
    }
    expect(body.sunset).toHaveLength(7);
    for (const s of body.sunset) expect(s.sunsetScore).toBe(42); // local stub
    expect(body.scoreSource).toBe('local');
    expect(body.sunsetHueConfigured).toBe(false);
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

  it('GET /sky without key → scoreSource local with local-model scores', async () => {
    delete process.env.SUNSETHUE_API_KEY;
    const res = await app.inject({ method: 'GET', url: '/sky?lat=52.23&lon=21' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.scoreSource).toBe('local');
    expect(body.sunsetScore).toBe(42);
    expect(body.sunriseScore).toBe(31);
  });

  it('GET /sky with SUNSETHUE_API_KEY set → scoreSource sunsethue', async () => {
    process.env.SUNSETHUE_API_KEY = 'test-key';
    try {
      const res = await app.inject({ method: 'GET', url: '/sky?lat=52.23&lon=21' });
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.scoreSource).toBe('sunsethue');
      expect(body.sunsetScore).toBe(88);
    } finally {
      delete process.env.SUNSETHUE_API_KEY;
    }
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
