import { AstroTime, GeoMoonState, KM_PER_AU } from 'astronomy-engine';
import type { GeoLocation } from './moon.js';

export type PerigeeApogeeType = 'perigee' | 'apogee';

export interface PerigeeApogeeEvent {
  type: PerigeeApogeeType;
  /** ISO 8601 UTC timestamp of the extremum */
  at: string;
  /** Earth-Moon center distance in km at the extremum */
  distanceKm: number;
}

const DAY = 86_400_000;
const SAMPLE_STEP = DAY / 2; // 12 h: the anomalistic month is ~27.55 d

/** Earth-Moon center distance in km at epoch ms `t`. */
function distanceKm(t: number): number {
  const state = GeoMoonState(new AstroTime(new Date(t)));
  return Math.hypot(state.x, state.y, state.z) * KM_PER_AU;
}

/**
 * Ternary-searches the extremum of the distance in [lo, hi] (a 24 h
 * neighbourhood of a coarse local extremum, hence unimodal).
 */
function refineExtremum(lo: number, hi: number, kind: PerigeeApogeeType): { time: number; dist: number } {
  const f = (t: number) => (kind === 'perigee' ? distanceKm(t) : -distanceKm(t));
  let a = lo;
  let b = hi;
  for (let i = 0; i < 80; i++) {
    const m1 = a + (b - a) / 3;
    const m2 = b - (b - a) / 3;
    if (f(m1) < f(m2)) b = m2;
    else a = m1;
  }
  const t = (a + b) / 2;
  return { time: t, dist: Math.abs(f(t)) };
}

/**
 * Finds perigees (local distance minima) and apogees (local maxima) of the
 * Moon in [from, to] (inclusive). Samples every 12 h over a ±1 day extended
 * window so extrema on the borders are not missed, then refines each coarse
 * candidate by ternary search. Same worldwide; `origin` is accepted for
 * interface uniformity.
 */
export function getPerigeeApogee(origin: GeoLocation, from: Date, to: Date): PerigeeApogeeEvent[] {
  void origin;
  const events: PerigeeApogeeEvent[] = [];
  const start = from.getTime() - DAY;
  const end = to.getTime() + DAY;

  const times: number[] = [];
  const dists: number[] = [];
  for (let t = Math.floor(start / SAMPLE_STEP) * SAMPLE_STEP; t <= end; t += SAMPLE_STEP) {
    times.push(t);
    dists.push(distanceKm(t));
  }

  for (let i = 1; i < dists.length - 1; i++) {
    const kind: PerigeeApogeeType | null =
      dists[i] < dists[i - 1] && dists[i] <= dists[i + 1]
        ? 'perigee'
        : dists[i] > dists[i - 1] && dists[i] >= dists[i + 1]
          ? 'apogee'
          : null;
    if (!kind) continue;
    const { time, dist } = refineExtremum(times[i - 1], times[i + 1], kind);
    if (time < from.getTime() || time > to.getTime()) continue;
    events.push({
      type: kind,
      at: new Date(time).toISOString(),
      distanceKm: dist,
    });
  }

  return events.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
}
