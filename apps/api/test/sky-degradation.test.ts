import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';

const dailyMock = vi.fn();
const aqMock = vi.fn();
vi.mock('../src/lib/providers/openmeteo.js', () => ({
  getOpenMeteoDaily: (...a: unknown[]) => dailyMock(...a),
  getAirQuality: (...a: unknown[]) => aqMock(...a),
}));

vi.mock('../src/lib/providers/sunsetlocal.js', () => ({
  getLocalSunset: vi.fn(async () => ({ sunsetScore: null, sunriseScore: null, source: 'unavailable' as const })),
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
      sunsetScore: null,
      sunriseScore: null,
      sunsetTime: null,
      sunriseTime: null,
    })),
  };
});

import { buildApp } from '../src/app';

describe('/sky partial degradation', () => {
  let app: ReturnType<typeof buildApp>;

  beforeAll(async () => {
    app = buildApp();
    await app.ready();
  });
  afterAll(async () => app.close());

  it('returns 200 with null weather when the forecast provider fails but AQI works', async () => {
    dailyMock.mockRejectedValue(new Error('openmeteo failed: HTTP 503'));
    aqMock.mockResolvedValue(42);
    delete process.env.SUNSETHUE_API_KEY;
    const res = await app.inject({ method: 'GET', url: '/sky?lat=45.4&lon=-75.7' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.tempMaxC).toBeNull();
    expect(body.sunrise).toBeNull();
    expect(body.aqi).toBe(42);
    expect(body.weatherAvailable).toBe(false);
    expect(body.aqiAvailable).toBe(true);
  });

  it('returns 200 with null aqi when only the AQI provider fails', async () => {
    dailyMock.mockResolvedValue({
      date: '2026-11-26',
      tempMaxC: 1.6,
      tempMinC: -0.6,
      precipMm: 0.3,
      sunrise: '2026-11-26T07:15',
      sunset: '2026-11-26T15:31',
      timezone: 'America/Toronto',
    });
    aqMock.mockRejectedValue(new Error('openmeteo failed: HTTP 503'));
    const res = await app.inject({ method: 'GET', url: '/sky?lat=45.4&lon=-75.7' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.tempMaxC).toBe(1.6);
    expect(body.aqi).toBeNull();
    expect(body.weatherAvailable).toBe(true);
    expect(body.aqiAvailable).toBe(false);
  });

  it('still returns 502 when both providers fail', async () => {
    dailyMock.mockRejectedValue(new Error('down'));
    aqMock.mockRejectedValue(new Error('down'));
    const res = await app.inject({ method: 'GET', url: '/sky?lat=45.4&lon=-75.7' });
    expect(res.statusCode).toBe(502);
    expect(res.json().error).toBeTruthy();
  });

  it('returns full data when both providers work', async () => {
    dailyMock.mockResolvedValue({
      date: '2026-11-26',
      tempMaxC: 1.6,
      tempMinC: -0.6,
      precipMm: 0.3,
      sunrise: '2026-11-26T07:15',
      sunset: '2026-11-26T15:31',
      timezone: 'America/Toronto',
    });
    aqMock.mockResolvedValue(85);
    const res = await app.inject({ method: 'GET', url: '/sky?lat=45.4&lon=-75.7' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.tempMaxC).toBe(1.6);
    expect(body.aqi).toBe(85);
    expect(body.weatherAvailable).toBe(true);
    expect(body.aqiAvailable).toBe(true);
  });
});
