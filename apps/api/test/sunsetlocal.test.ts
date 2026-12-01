import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getLocalSunset, __resetLocalSunsetForTests } from '../src/lib/providers/sunsetlocal.js';

function openMeteoResponse(hourly: {
  time: string[];
  cloud_cover_low: number[];
  cloud_cover_mid: number[];
  cloud_cover_high: number[];
  relativehumidity_2m: number[];
}): Response {
  return new Response(JSON.stringify({ hourly }), { status: 200, headers: { 'content-type': 'application/json' } });
}

function makeHourly(cloud: { low: number; mid: number; high: number }, humidity: number): Parameters<typeof openMeteoResponse>[0] {
  const time: string[] = [];
  const low: number[] = [], mid: number[] = [], high: number[] = [], rh: number[] = [];
  for (let h = 0; h < 24; h++) {
    time.push(`2026-12-01T${String(h).padStart(2, '0')}:00`);
    low.push(cloud.low);
    mid.push(cloud.mid);
    high.push(cloud.high);
    rh.push(humidity);
  }
  return { time, cloud_cover_low: low, cloud_cover_mid: mid, cloud_cover_high: high, relativehumidity_2m: rh };
}

describe('sunsetlocal provider', () => {
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    __resetLocalSunsetForTests();
    globalThis.fetch = origFetch;
  });

  it('clear-sky day (all layers 0, humidity 75) → moderate score 15-45, source local', async () => {
    const fetchMock = vi.fn(async () => openMeteoResponse(makeHourly({ low: 0, mid: 0, high: 0 }, 75)));
    globalThis.fetch = fetchMock as typeof fetch;
    const res = await getLocalSunset('2026-12-01', 45.41, -75.7);
    expect(res.source).toBe('local');
    expect(res.sunsetScore).not.toBeNull();
    expect(res.sunsetScore!).toBeGreaterThanOrEqual(15);
    expect(res.sunsetScore!).toBeLessThanOrEqual(45);
  });

  it('thick high cloud day (high 80, others 0, humidity 50) → score ≥ 60', async () => {
    const fetchMock = vi.fn(async () => openMeteoResponse(makeHourly({ low: 0, mid: 0, high: 80 }, 50)));
    globalThis.fetch = fetchMock as typeof fetch;
    const res = await getLocalSunset('2026-12-01', 45.41, -75.7);
    expect(res.source).toBe('local');
    expect(res.sunsetScore).not.toBeNull();
    expect(res.sunsetScore!).toBeGreaterThanOrEqual(60);
  });

  it('fetch rejects → resolves { sunsetScore: null, sunriseScore: null, source: unavailable }', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error('open-meteo down');
    }) as typeof fetch;
    const res = await getLocalSunset('2026-12-01', 45.41, -75.7);
    expect(res).toEqual({ sunsetScore: null, sunriseScore: null, source: 'unavailable' });
  });

  it('uses utc_offset_seconds to map the UTC event time to the local wall-clock hour slot', async () => {
    // Ottawa December: sunset ~21:15Z = 16:15 local (offset -5h). Make only
    // the 16:00 local slot cloudy; if the provider wrongly sampled the 21:00
    // slot the score would be the clear-sky floor instead.
    const hourly = makeHourly({ low: 0, mid: 0, high: 0 }, 75);
    hourly.cloud_cover_high[16] = 80;
    const fetchMock = vi.fn(async () => new Response(
      JSON.stringify({ utc_offset_seconds: -18000, hourly }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ));
    globalThis.fetch = fetchMock as typeof fetch;
    const res = await getLocalSunset('2026-12-01', 45.41, -75.7);
    expect(res.source).toBe('local');
    expect(res.sunsetScore).not.toBeNull();
    // clear-sky (RH 75) scores ~16; the cloud slot at local 16:00 must raise it well past the clear band
    expect(res.sunsetScore!).toBeGreaterThan(45);
  });

  it('caches: second identical call does not re-fetch', async () => {
    const fetchMock = vi.fn(async () => openMeteoResponse(makeHourly({ low: 0, mid: 0, high: 0 }, 75)));
    globalThis.fetch = fetchMock as typeof fetch;
    await getLocalSunset('2026-12-01', 45.41, -75.7);
    await getLocalSunset('2026-12-01', 45.41, -75.7);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
