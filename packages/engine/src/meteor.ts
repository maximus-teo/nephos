export interface MeteorShowerEvent {
  type: 'meteor-shower';
  /** ISO 8601 UTC midnight of the peak day */
  at: string;
  /** Shower name, e.g. "Perseids" */
  name: string;
}

/** [month, day] in the civil calendar; dates are typical, not exact per year. */
type MonthDay = [month: number, day: number];

interface Shower {
  name: string;
  /** [month, day] of the typical peak */
  peak: MonthDay;
}

/**
 * The major annual meteor showers with their typical peak day. Peaks shift
 * by a day or so year to year; the table is intentionally approximate, and
 * the event is emitted at UTC midnight of the peak day (best viewing is the
 * pre-dawn hours after).
 */
const SHOWERS: Shower[] = [
  { name: 'Quadrantids', peak: [1, 3] },
  { name: 'Lyrids', peak: [4, 22] },
  { name: 'Eta Aquariids', peak: [5, 5] },
  { name: 'Perseids', peak: [8, 12] },
  { name: 'Orionids', peak: [10, 21] },
  { name: 'Leonids', peak: [11, 17] },
  { name: 'Geminids', peak: [12, 14] },
  { name: 'Ursids', peak: [12, 22] },
];

/**
 * Finds meteor shower peaks in [from, to] (inclusive). Showers are annual,
 * so each shower is checked once per calendar year touched by the window.
 */
export function getMeteorShowers(from: Date, to: Date): MeteorShowerEvent[] {
  const events: MeteorShowerEvent[] = [];
  const fromYear = from.getUTCFullYear();
  const toYear = to.getUTCFullYear();
  for (const shower of SHOWERS) {
    for (let year = fromYear; year <= toYear; year++) {
      const t = Date.UTC(year, shower.peak[0] - 1, shower.peak[1]);
      if (t < from.getTime() || t > to.getTime()) continue;
      events.push({ type: 'meteor-shower', at: new Date(t).toISOString(), name: shower.name });
    }
  }
  return events.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
}
