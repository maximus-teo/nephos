import { describe, it, expect } from 'vitest';
import { getMeteorShowers } from '../src/meteor';

describe('getMeteorShowers', () => {
  it('returns the 8 major showers for a full year at UTC midnight of the typical peak day', () => {
    const events = getMeteorShowers(new Date('2025-01-01'), new Date('2025-12-31'));
    expect(events).toHaveLength(8);
    const expected: Array<[string, string]> = [
      ['Quadrantids', '2025-01-03'],
      ['Lyrids', '2025-04-22'],
      ['Eta Aquariids', '2025-05-05'],
      ['Perseids', '2025-08-12'],
      ['Orionids', '2025-10-21'],
      ['Leonids', '2025-11-17'],
      ['Geminids', '2025-12-14'],
      ['Ursids', '2025-12-22'],
    ];
    for (const [name, date] of expected) {
      const e = events.find(x => x.name === name);
      expect(e, name).toBeDefined();
      expect(e!.at).toBe(`${date}T00:00:00.000Z`);
    }
    const times = events.map(e => new Date(e.at).getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it('catches the Quadrantids peak for a window straddling New Year', () => {
    const events = getMeteorShowers(new Date('2024-12-28'), new Date('2025-01-08'));
    expect(events).toHaveLength(1);
    expect(events[0].name).toBe('Quadrantids');
    expect(events[0].at).toBe('2025-01-03T00:00:00.000Z');
  });

  it('returns nothing for a shower-free gap', () => {
    const events = getMeteorShowers(new Date('2025-06-01'), new Date('2025-06-30'));
    expect(events).toHaveLength(0);
  });
});
