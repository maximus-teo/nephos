# Nephos — Keyless Sunset Score (local ray/vertical-band model) — Design

Date: 2026-11-26

## Intent

Let Nephos predict sunrise/sunset "color quality" scores **with no SunsetHue
API key**, using the same physics SunsetHue's whitepaper describes, fed by
free Open-Meteo data. The user will eyeball-verify how accurate the scores
are against real sunsets and against sunsethue.com.

## What we can and cannot replicate (honest scope)

- **Can build:** a physics-based **1D vertical-band model**. Data source
  (verified live, no key): Open-Meteo hourly `cloud_cover_low`,
  `cloud_cover_mid`, `cloud_cover_high` (0–100%), surface
  `relativehumidity_2m`, and sunset time + golden-hour duration computed by
  our engine from `astronomy-engine`.
- **Cannot replicate exactly:** the whitepaper's literal **2D ray-march**,
  which needs a *spatial* cloud field (many range cells toward the horizon).
  We only have the local column by altitude band, so we approximate. Result:
  scores **correlate** with reality/SunsetHue, not identical numbers.
- All magic constants are **initial tuning knobs** the user calibrates by
  comparing to real sunsets. They live in one place (`constants`) so tuning
  is a single-file change.

## The model (physics from the whitepaper)

At the golden hour for the day (the hour containing sunset; sunrise analog):
inputs in [0,1]: `h`=high cloud, `m`=mid cloud, `l`=low cloud, `rh`=surface
relative humidity.

Base cloud-color potential (each term a knob):
```
highContrib = HIGH_W     * h * (1 - HIGH_DAMP*h)   // high clouds: best reflectors, taper when very thick
midContrib  = MID_W      * m * (1 - MID_DAMP*m)     // mid clouds: some color, less potent
lowPenalty  = LOW_PEN    * l                        // low cloud near horizon blocks/dims
clearBonus  = CLEAR_W    * (1 - (h+m+l)/3)          // a mostly-clear sky still gives a clean sunset
raw = highContrib + midContrib - lowPenalty + clearBonus
raw = clamp(raw, 0, 100)
```
Post-processing (whitepaper §Post-processing):
```
humidityFactor = clamp(1 - HUM_SLOPE*(rh - 0.5), HUM_MIN, HUM_MAX)
durationFactor = 1 + DUR_SLOPE*((goldenMin - DUR_BASE)/DUR_BASE)   // long golden hour (high lat) boosts
quality = clamp(raw * humidityFactor * durationFactor, 0, 100)
score   = round(quality)
```
Initial constants (tunable):
`HIGH_W=60, HIGH_DAMP=0.4, MID_W=25, MID_DAMP=0.5, LOW_PEN=45, CLEAR_W=15,
HUM_SLOPE=0.3, HUM_MIN=0.7, HUM_MAX=1.1, DUR_SLOPE=0.2, DUR_BASE=20`.

Rationale for signs: high clouds lit from below by a low sun = the classic
streaky orange sky (positive, strongest); low cloud/fog at the horizon
usually hides the sun or makes it dull (negative); a fully clear sky is a
decent-but-undramatic sunset (small positive floor). These match the
whitepaper's "middle high and high clouds receive a higher reflection
potential… if there are no clouds that can reflect the light back, the
reflection potential is low."

## Integration

- **New provider** `apps/api/src/lib/providers/sunsetlocal.ts`:
  `getLocalSunset(day, lat, lon) -> { sunsetScore, sunriseScore, source:'local' }`.
  Fetches Open-Meteo hourly low/mid/high cloud + surface humidity for that
  UTC day (cached 6 h, same pattern as the SunsetHue provider). Uses the
  engine for sunset/sunrise times + golden-hour minutes. Never throws on
  provider failure — resolves `null` scores (mirrors SunsetHue keyless
  behavior) so the dashboard degrades gracefully.
- **New engine functions** (pure, unit-tested):
  `getGoldenHourMinutes(origin, date) -> { sunriseMin, sunsetMin }` — civil
  twilight (sun at −6°) minus actual set, via `SearchRiseSet`/`SearchAltitude`.
- **`/sky` and `/events`** keep `sunsetScore`/`sunriseScore` but gain
  `scoreSource: 'sunsethue' | 'local' | 'unavailable'`. Selection:
  - SunsetHue key configured → use SunsetHue, `scoreSource='sunsethue'`.
  - else → use local model, `scoreSource='local'`.
  - both fail → `null` scores, `scoreSource='unavailable'`.
- **Web**: `TodayCard` and `SunsetStrip` are unchanged except they may read
  `scoreSource` to show a tiny label ("local model" vs "SunsetHue") so the
  user can tell which engine produced a score while verifying accuracy.
  Add `scoreSource` to the `SkyResponse`/`EventsResponse` types in `api.ts`.

## Non-goals

- 2D spatial ray-march (needs a multi-cell cloud field — out of scope for a
  prototype; would mean dozens of geocoded requests).
- Uncertainty metric, horizon-clouds metric, highlight-time metric
  (whitepaper "extensions" — later).
- Autocalibration / backtesting harness (user verifies by eye for now).

## Testing

- Engine: golden-hour minutes for a known location/date (sanity ranges +
  monotonic latitude behavior); a couple of pinned values.
- Provider (stubbed fetch): clear-sky day → moderate score (clearBonus
  floor, no high cloud); thick high-cloud day → high score; heavy low-cloud
  day → low score; high humidity lowers the score; a keyless call never
  throws.
- API: `/sky` and `/events` return `scoreSource='local'` when no key;
  `='sunsethue'` when a key is set.
