import { describe, it, expect, beforeAll, afterAll, vi, beforeEach } from 'vitest';

const geocodeMock = vi.fn();
vi.mock('../src/lib/providers/geocoding.js', () => ({
  geocode: (...args: unknown[]) => geocodeMock(...args),
  __resetGeocodeForTests: vi.fn(),
}));

import { buildApp } from '../src/app';

describe('/geocode', () => {
  let app: ReturnType<typeof buildApp>;

  beforeAll(async () => {
    app = buildApp();
    await app.ready();
  });
  afterAll(async () => app.close());

  beforeEach(() => {
    geocodeMock.mockReset();
  });

  it('returns matched places with name/lat/lon and admin1/country strings-or-null', async () => {
    geocodeMock.mockResolvedValue([
      { name: 'Toronto', admin1: 'Ontario', country: 'Canada', lat: 43.70643, lon: -79.39864 },
      { name: 'Toronto', admin1: null, country: 'United States', lat: 40.46423, lon: -80.60091 },
    ]);
    const res = await app.inject({ method: 'GET', url: '/geocode?q=toronto' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.results).toHaveLength(2);
    for (const r of body.results) {
      expect(typeof r.name).toBe('string');
      expect(typeof r.lat).toBe('number');
      expect(typeof r.lon).toBe('number');
      expect(r.admin1 === null || typeof r.admin1 === 'string').toBe(true);
      expect(r.country === null || typeof r.country === 'string').toBe(true);
    }
    expect(geocodeMock).toHaveBeenCalledTimes(1);
    expect(geocodeMock).toHaveBeenCalledWith('toronto');
  });

  it('rejects missing or whitespace-only q with 400 and does not call the provider', async () => {
    for (const url of ['/geocode', '/geocode?q=%20%20']) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(400);
      expect(res.json().error).toBeTruthy();
    }
    expect(geocodeMock).not.toHaveBeenCalled();
  });

  it('returns 200 with an empty results array when nothing matches', async () => {
    geocodeMock.mockResolvedValue([]);
    const res = await app.inject({ method: 'GET', url: '/geocode?q=qqqqzzzz' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ results: [] });
  });

  it('returns 502 JSON when the provider fails', async () => {
    geocodeMock.mockRejectedValue(new Error('geocoding failed: HTTP 500'));
    const res = await app.inject({ method: 'GET', url: '/geocode?q=broken' });
    expect(res.statusCode).toBe(502);
    expect(res.json().error).toBeTruthy();
  });

  it('URL-encodes the query before passing it to the provider', async () => {
    geocodeMock.mockResolvedValue([]);
    const res = await app.inject({ method: 'GET', url: '/geocode?q=%3C%3E%26%22' });
    expect(res.statusCode).toBe(200);
    expect(geocodeMock).toHaveBeenCalledWith('<>&"');
  });
});
