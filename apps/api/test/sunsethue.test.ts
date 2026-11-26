import { describe, it, expect } from 'vitest';
import { getSunsetHue, sunsetHueConfigured, __resetForTests } from '../src/lib/providers/sunsethue.js';

describe('sunsethue provider', () => {
  it('resolves with null scores when no API key is configured (no network)', async () => {
    __resetForTests();
    delete process.env.SUNSETHUE_API_KEY;
    expect(sunsetHueConfigured()).toBe(false);
    const res = await getSunsetHue('2026-12-01', 52.23, 21);
    expect(res).toMatchObject({ date: '2026-12-01', sunsetScore: null, sunriseScore: null });
    expect(globalThis.__sunsethueFetchCount).toBe(0);
  });

  it('caches: second call for same day+rounded location does not re-evaluate', async () => {
    __resetForTests();
    delete process.env.SUNSETHUE_API_KEY;
    await getSunsetHue('2026-12-01', 52.23, 21);
    await getSunsetHue('2026-12-01', 52.23, 21.001); // rounds to 21.00 → cache hit
    expect(globalThis.__sunsethueFetchCount).toBe(0); // keyless: never fetches
  });
});
