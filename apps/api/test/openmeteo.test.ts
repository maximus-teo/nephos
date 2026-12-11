import { describe, it, expect, afterEach, vi } from 'vitest';
import { getOpenMeteoDaily, getAirQuality, getLocationTimezone, __resetOpenMeteoForTests } from '../src/lib/providers/openmeteo.js';

const dailyBody = {
  timezone: 'Europe/Warsaw',
  daily: {
    time: ['2026-11-26'],
    temperature_2m_max: [1.6],
    temperature_2m_min: [-0.6],
    precipitation_sum: [0.3],
    sunrise: ['2026-11-26T07:15'],
    sunset: ['2026-11-26T15:31'],
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
  __resetOpenMeteoForTests();
});

describe('openmeteo provider', () => {
  it('retries a 503 overload once, then returns the data', async () => {
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        calls++;
        if (calls === 1) return new Response('{"error":true}', { status: 503 });
        return new Response(JSON.stringify(dailyBody), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }),
    );
    const daily = await getOpenMeteoDaily(52.23, 21);
    expect(daily.tempMaxC).toBe(1.6);
    expect(calls).toBe(2);
  });

  it('gives up after the retry and throws (caller maps to 502)', async () => {
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        calls++;
        return new Response('{"error":true}', { status: 503 });
      }),
    );
    await expect(getAirQuality(52.23, 21)).rejects.toThrow('openmeteo failed');
    expect(calls).toBe(2);
  });

  it('does not retry 4xx errors', async () => {
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        calls++;
        return new Response('{"reason":"client error"}', { status: 400 });
      }),
    );
    await expect(getOpenMeteoDaily(52.23, 21)).rejects.toThrow('openmeteo failed: HTTP 400');
    expect(calls).toBe(1);
  });

  it('resolves the IANA timezone and caches the lookup', async () => {
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        calls++;
        return new Response(JSON.stringify({ timezone: 'Europe/Warsaw' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }),
    );
    expect(await getLocationTimezone(52.23, 21)).toBe('Europe/Warsaw');
    expect(await getLocationTimezone(52.23, 21)).toBe('Europe/Warsaw');
    expect(calls).toBe(1);
  });

  it('throws when the response carries no timezone', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }),
      ),
    );
    await expect(getLocationTimezone(52.23, 21)).rejects.toThrow('no timezone');
  });
});
