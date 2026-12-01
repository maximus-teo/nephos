import { describe, it, expect, afterEach, vi } from 'vitest';
import { geocode, __resetGeocodeForTests } from '../src/lib/providers/geocoding.js';

describe('geocode provider cache', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    __resetGeocodeForTests();
  });

  it('calls the network once for repeated identical queries (case/whitespace-insensitive key)', async () => {
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        calls++;
        return new Response(
          JSON.stringify({
            results: [
              { name: 'Warsaw', country: 'Poland', latitude: 52.23, longitude: 21.01 },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }),
    );

    const first = await geocode('warsaw');
    expect(first).toEqual([{ name: 'Warsaw', admin1: null, country: 'Poland', lat: 52.23, lon: 21.01 }]);
    const second = await geocode('Warsaw ');
    expect(second).toEqual(first);
    expect(calls).toBe(1);
  });

  it('throws on non-2xx and does not cache the failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 500 })));
    await expect(geocode('broken')).rejects.toThrow('geocoding failed: HTTP 500');
    // after the failure, a retried query must attempt the network again
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        calls++;
        return new Response(JSON.stringify({}), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }),
    );
    const out = await geocode('broken');
    expect(out).toEqual([]); // no `results` key → empty array
    expect(calls).toBe(1);
  });
});
