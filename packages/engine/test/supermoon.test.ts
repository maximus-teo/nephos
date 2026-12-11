import { describe, it, expect } from 'vitest';
import { isSupermoon, isMicromoon, SUPERMOON_MAX_DISTANCE_KM, MICROMOON_MIN_DISTANCE_KM, type MoonEvent } from '../src/supermoon';

const mk = (type: MoonEvent['type'], at: string, d: number): MoonEvent => ({ type, at, distanceKm: d });

describe('isSupermoon', () => {
  it('flags full moons closer than the 362 000 km threshold, ignoring new moons', () => {
    const events: MoonEvent[] = [
      mk('full-moon', '2026-12-09T00:52:31Z', 404_678),
      mk('new-moon', '2026-12-24T01:28:45Z', 363_000),
      mk('full-moon', '2027-01-07T20:25:05Z', 406_514),
      mk('full-moon', '2027-02-06T15:56:47Z', 356_500), // real perigee full moon
    ];
    expect([...isSupermoon(events)]).toEqual([3]);
  });

  it('flags none when all full moons are far', () => {
    const events: MoonEvent[] = [
      mk('full-moon', '2026-12-09T00:52:31Z', 404_678),
      mk('full-moon', '2027-01-07T20:25:05Z', 406_514),
      mk('full-moon', '2027-02-06T15:56:47Z', 402_700),
    ];
    expect(isSupermoon(events).size).toBe(0);
  });

  it('threshold constant is 362 000 km', () => {
    expect(SUPERMOON_MAX_DISTANCE_KM).toBe(362_000);
  });
});

describe('isMicromoon', () => {
  it('flags full moons farther than the 402 000 km threshold, ignoring new moons', () => {
    const events: MoonEvent[] = [
      mk('full-moon', '2025-04-13T00:22:55Z', 406_000), // real apogee full moon
      mk('new-moon', '2025-04-27T19:31:42Z', 406_000),
      mk('full-moon', '2025-05-12T16:56:34Z', 403_970),
      mk('full-moon', '2025-06-11T07:44:26Z', 378_000),
    ];
    expect([...isMicromoon(events)]).toEqual([0, 2]);
  });

  it('flags none when all full moons are close', () => {
    const events: MoonEvent[] = [
      mk('full-moon', '2025-06-11T07:44:26Z', 378_000),
      mk('full-moon', '2025-07-10T20:37:22Z', 390_000),
    ];
    expect(isMicromoon(events).size).toBe(0);
  });

  it('threshold constant is 402 000 km', () => {
    expect(MICROMOON_MIN_DISTANCE_KM).toBe(402_000);
  });
});
