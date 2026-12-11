import type { MoonEvent } from './moon.js';

/**
 * Indices (into `events`) of blue moons: the second full moon within a UTC
 * calendar month (the "calendar month" definition, the most common one).
 */
export function blueMoonIndices(events: MoonEvent[]): Set<number> {
  const countByMonth = new Map<string, number>();
  const result = new Set<number>();
  events.forEach((e, index) => {
    if (e.type !== 'full-moon') return;
    const key = e.at.slice(0, 7); // YYYY-MM in UTC
    const n = (countByMonth.get(key) ?? 0) + 1;
    countByMonth.set(key, n);
    if (n === 2) result.add(index);
  });
  return result;
}

/**
 * Indices (into `events`) of harvest moons: the full moon closest in time
 * to each given autumnal equinox (ISO UTC string, typically one per year
 * over an extended window).
 */
export function harvestMoonIndices(events: MoonEvent[], autumnalEquinoxes: string[]): Set<number> {
  const result = new Set<number>();
  const fullMoons = events
    .map((e, index) => ({ e, index }))
    .filter(({ e }) => e.type === 'full-moon');
  for (const equinox of autumnalEquinoxes) {
    const t = Date.parse(equinox);
    let best = -1;
    let bestDiff = Infinity;
    for (const { e, index } of fullMoons) {
      const diff = Math.abs(Date.parse(e.at) - t);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = index;
      }
    }
    if (best >= 0) result.add(best);
  }
  return result;
}
