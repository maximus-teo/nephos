import { describe, it, expect, beforeEach, vi } from 'vitest';
import { scoreSunset } from '@nephos/engine';
import { getLocalSunset, __resetLocalSunsetForTests } from '../src/lib/providers/sunsetlocal.js';

/** Build an N-day hourly frame as returned by Open-Meteo (local wall-clock, "YYYY-MM-DDTHH:MM"). */
function makeFrame(startDay: string, days: number, dayCloud: { low: number; mid: number; high: number }[]): {
  utc_offset_seconds: number;
  hourly: {
    time: string[];
    cloud_cover_low: number[];
    cloud_cover_mid: number[];
    cloud_cover_high: number[];
    relativehumidity_2m: number[];
  };
} {
  const time: string[] = [];
  const low: number[] = [];
  const mid: number[] = [];
  const high: number[] = [];
  const rh: number[] = [];
  const start = new Date(`${startDay}T00:00:00Z`);
  for (let d = 0; d < days; d++) {
    const dayIso = new Date(start.getTime() + d * 86400000).toISOString().slice(0, 10);
    const cloud = dayCloud[Math.min(d, dayCloud.length - 1)];
    for (let h = 0; h < 24; h++) {
      time.push(`${dayIso}T${String(h).padStart(2, '0')}:00`);
      low.push(cloud.low);
      mid.push(cloud.mid);
      high.push(cloud.high);
      rh.push(80);
    }
  }
  return { utc_offset_seconds: -18000, hourly: { time, cloud_cover_low: low, cloud_cover_mid: mid, cloud_cover_high: high, relativehumidity_2m: rh } };
}

function responseFor(frame: ReturnType<typeof makeFrame>): Response {
  return new Response(JSON.stringify(frame), { status: 200, headers: { 'content-type': 'application/json' } });
}

describe('sunsetlocal provider', () => {
  const origFetch = globalThis.fetch;
  const clearScore = scoreSunset({ high: 0, mid: 0, low: 0, humidity: 0.8, goldenMinutes: 39 });
  const cloudyScore = scoreSunset({ high: 0.8, mid: 0.1, low: 0.1, humidity: 0.8, goldenMinutes: 39 });

  beforeEach(() => {
    __resetLocalSunsetForTests();
    globalThis.fetch = origFetch;
  });

  it('scores each day from its own hourly data (a week is not one day repeated)', async () => {
    // day 1 clear, day 2 thick high cloud — sunset falls at local 16:00 for both
    const frame = makeFrame('2026-12-01', 8, [{ low: 0, mid: 0, high: 0 }, { low: 0.1, mid: 0.1, high: 0.8 }].map(c => ({
      low: Math.round(c.low * 100),
      mid: Math.round(c.mid * 100),
      high: Math.round(c.high * 100),
    })));
    globalThis.fetch = vi.fn(async () => responseFor(frame)) as typeof fetch;
    const d1 = await getLocalSunset('2026-12-01', 45.41, -75.7);
    const d2 = await getLocalSunset('2026-12-02', 45.41, -75.7);
    expect(d1.source).toBe('local');
    expect(d1.sunsetScore).toBe(clearScore);
    expect(d2.sunsetScore).toBe(cloudyScore);
    expect(cloudyScore).toBeGreaterThan(clearScore + 20);
  });

  it('requests a multi-day hourly window covering the next week (not just today)', async () => {
    const urls: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return responseFor(makeFrame('2026-12-01', 8, [{ low: 0, mid: 0, high: 0 }]));
    }) as typeof fetch;
    await getLocalSunset('2026-12-01', 45.41, -75.7);
    expect(urls.length).toBeGreaterThan(0);
    expect(urls[0]).toContain('start_date=2026-12-01');
    expect(urls[0]).toContain('end_date=2026-12-08');
  });

  it('caches: second identical call does not re-fetch', async () => {
    const fetchMock = vi.fn(async () => responseFor(makeFrame('2026-12-01', 8, [{ low: 0, mid: 0, high: 0 }])));
    globalThis.fetch = fetchMock as typeof fetch;
    await getLocalSunset('2026-12-01', 45.41, -75.7);
    await getLocalSunset('2026-12-01', 45.41, -75.7);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('uses utc_offset_seconds to map the UTC event time to the local wall-clock hour slot', async () => {
    // Ottawa December: sunset ~21:15Z = 16:15 local (offset -5h). Make only
    // the 16:00 local slot of the first day cloudy; if the provider wrongly
    // sampled the 21:00 slot (or the wrong day) the score would be the clear-sky floor.
    const frame = makeFrame('2026-12-01', 8, [{ low: 0, mid: 0, high: 0 }]);
    frame.hourly.cloud_cover_high[16] = 80;
    globalThis.fetch = vi.fn(async () => responseFor(frame)) as typeof fetch;
    const res = await getLocalSunset('2026-12-01', 45.41, -75.7);
    expect(res.source).toBe('local');
    expect(res.sunsetScore).not.toBeNull();
    // clear-sky (RH 80) scores ~16; the cloud slot at local 16:00 must raise it well past the clear band
    expect(res.sunsetScore!).toBeGreaterThan(45);
  });

  it('fetch rejects → resolves { sunsetScore: null, sunriseScore: null, source: unavailable }', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error('open-meteo down');
    }) as typeof fetch;
    const res = await getLocalSunset('2026-12-01', 45.41, -75.7);
    expect(res).toEqual({ sunsetScore: null, sunriseScore: null, source: 'unavailable' });
  });
});
