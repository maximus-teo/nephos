/**
 * Local sunset quality model — vertical-band approximation of the
 * SunsetHue whitepaper's ray-march, fed by Open-Meteo layered cloud
 * cover + surface humidity + engine-computed golden-hour duration.
 *
 * The high/mid contributions are multiplied by an occlusion factor for
 * low cloud (the horizon layer blocks the low sun that lights them).
 *
 * All constants are initial tuning knobs the user calibrates by comparing
 * scores to real sunsets; they live here in one place.
 */
export const LOCAL_SUNSET_CONSTANTS = {
  HIGH_W: 70,
  HIGH_DAMP: 0.3,
  MID_W: 25,
  MID_DAMP: 0.5,
  LOW_PEN: 45,
  CLEAR_W: 15,
  HUM_SLOPE: 0.3,
  HUM_MIN: 0.7,
  HUM_MAX: 1.1,
  DUR_SLOPE: 0.2,
  DUR_BASE: 20,
} as const;

export interface CloudInputs {
  /** high-cloud cover, 0–1 */
  high: number;
  /** mid-cloud cover, 0–1 */
  mid: number;
  /** low-cloud cover, 0–1 */
  low: number;
  /** surface relative humidity, 0–1 */
  humidity: number;
  /** golden-hour duration in minutes (0° to −6° twilight) */
  goldenMinutes: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/**
 * Score a sunset (or sunrise) 0–100 from golden-hour cloud/humidity
 * conditions. High clouds lit from below by the low sun produce the best
 * color; low cloud at the horizon blocks or dims it; a fully clear sky
 * is decent but undramatic (a small floor, not zero).
 */
export function scoreSunset(c: CloudInputs): number {
  const { HIGH_W, HIGH_DAMP, MID_W, MID_DAMP, LOW_PEN, CLEAR_W, HUM_SLOPE, HUM_MIN, HUM_MAX, DUR_SLOPE, DUR_BASE } =
    LOCAL_SUNSET_CONSTANTS;

  const highContrib = HIGH_W * c.high * (1 - HIGH_DAMP * c.high);
  const midContrib = MID_W * c.mid * (1 - MID_DAMP * c.mid);
  const lowPenalty = LOW_PEN * c.low;
  const clearBonus = CLEAR_W * (1 - (c.high + c.mid + c.low) / 3);
  // Occlusion: low cloud near the horizon blocks the low sun, so only a
  // fraction of the high/mid color potential is actually lit. Linear +
  // quadratic so a full low layer (l=1) cuts it to zero while a thin layer
  // barely dims.
  const occlusion = 1 - 0.5 * c.low - 0.5 * c.low * c.low;

  const raw = clamp((highContrib + midContrib) * occlusion - lowPenalty + clearBonus, 0, 100);

  const humidityFactor = clamp(1 - HUM_SLOPE * (c.humidity - 0.5), HUM_MIN, HUM_MAX);
  const durationFactor = 1 + DUR_SLOPE * ((c.goldenMinutes - DUR_BASE) / DUR_BASE);

  const quality = clamp(raw * humidityFactor * durationFactor, 0, 100);
  return Math.round(quality);
}
