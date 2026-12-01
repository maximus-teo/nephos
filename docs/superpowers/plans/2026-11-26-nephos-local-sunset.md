# Nephos Local Sunset Score — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keyless 0–100 sunrise/sunset quality scores from a local vertical-band cloud model (Open-Meteo low/mid/high cloud + humidity + engine-computed golden-hour duration), selectable against SunsetHue via `scoreSource`.

**Architecture:** Pure scoring + golden-hour functions in `packages/engine`; a new `sunsetlocal` provider in `apps/api` (Open-Meteo layered cloud, cached, never throws); `/sky` + `/events` gain `scoreSource: 'sunsethue' | 'local' | 'unavailable'`; web shows a small source label.

**Tech Stack:** same as project — TS strict, vitest, Fastify, React+Vite, `astronomy-engine`.

**Spec:** `docs/superpowers/specs/2026-11-26-nephos-local-sunset-design.md` (read it — the model formula and constants are there; they are binding).

## Global Constraints

- Tests: `pnpm -r test`; builds: `pnpm -r build` (must stay green; web build runs `tsc --noEmit`).
- Open-Meteo layered cloud (verified live, no key): `https://api.open-meteo.com/v1/forecast?latitude=..&longitude=..&hourly=cloud_cover_low,cloud_cover_mid,cloud_cover_high,relativehumidity_2m&timezone=auto&forecast_days=1`. **Note:** the `pressure_levels` param is silently ignored by this endpoint — do NOT use it.
- Engine golden-hour (verified): via `SearchAltitude(Body.Sun, observer, direction, dateStart, limitDays, altitude)` with altitude 0 and −6; `sunsetMin = civilSet − set`, `sunriseMin = rise − civilRise` (both positive, ~39 min at 45°N Dec).
- All model constants live in ONE exported `LOCAL_SUNSET_CONSTANTS` object in the engine (single place for user tuning).
- Local provider must **resolve** (never reject) with `null` scores on any failure — same contract as the SunsetHue keyless path.
- Commit after every task.

## Review Focus

- **Clear-sky day**: score must land in a moderate band (the clearBonus floor ~15), NOT 0 and NOT 100 — a clear sunset is decent, not spectacular, not invisible. Pinned in Task 2.
- **All layers 100% (full overcast)**: low cloud must drag the score down to a low band — a sun hidden by stratus is a dull sunset. Pinned in Task 2.
- **Golden-hour data unavailable** (Open-Meteo down): score is `null`, provider resolves, `scoreSource='unavailable'`. Pinned in Task 3 (stubbed fetch failure).
- **Midnight edge**: at polar locations a day with no sunset, `getGoldenHourMinutes` returns `null` for that event and the score is `null`, not NaN/Infinity. Pinned in Task 1.
- **Key configured**: SunsetHue still wins (`scoreSource='sunsethue'`); local model is the fallback, not a replacement. Pinned in Task 3.

---

### Task 1: Engine — golden-hour minutes

**Files:**
- Create: `packages/engine/src/goldenhour.ts`
- Modify: `packages/engine/src/index.ts` (re-export)
- Test: `packages/engine/test/goldenhour.test.ts`

**Interfaces:**
- Consumes: `astronomy-engine` (`SearchAltitude`, `Body`, `Observer`), `GeoLocation` from `moon.ts`.
- Produces (Task 2): `function getGoldenHourMinutes(origin: GeoLocation, date: Date): { sunriseMin: number | null; sunsetMin: number | null }` — civil-twilight duration in minutes; `null` when that event doesn't occur on the given day (polar cases).

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, it, expect } from 'vitest';
import { getGoldenHourMinutes, type GeoLocation } from '../src/goldenhour';

const ottawa: GeoLocation = { lat: 45.41, lon: -75.7 };
const reykjavik: GeoLocation = { lat: 64.1, lon: -21.9 };

describe('getGoldenHourMinutes', () => {
  it('gives ~39 min at 45N in December (±10 min) for both events', () => {
    const g = getGoldenHourMinutes(ottawa, new Date('2026-12-01'));
    expect(g.sunsetMin).toBeGreaterThan(29);
    expect(g.sunsetMin).toBeLessThan(49);
    expect(g.sunriseMin).toBeGreaterThan(29);
    expect(g.sunriseMin).toBeLessThan(49);
  });

  it('is larger at higher latitude on the same date (winter)', () => {
    const gLow = getGoldenHourMinutes(ottawa, new Date('2026-12-01'));
    const gHigh = getGoldenHourMinutes(reykjavik, new Date('2026-12-01'));
    expect(gHigh.sunsetMin).toBeGreaterThan(gLow.sunsetMin!);
  });

  it('returns null for events that do not occur (midnight sun: Reykjavik June sunrise/sunset)', () => {
    const g = getGoldenHourMinutes(reykjavik, new Date('2026-06-21'));
    expect(g.sunsetMin ?? g.sunriseMin ?? 'both-null').toBe('both-null');
  });
});
```

(If the 2026-06-21 Reykjavik case has the sun grazing −6° and SearchAltitude finds an event, pick a date/location where the event genuinely doesn't happen — e.g. Tromsø 69.65N, 2026-06-21 — and adjust the constant; the pin is the null behavior, not the date.)

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @nephos/engine test`
Expected: FAIL — `../src/goldenhour` not found.

- [ ] **Step 3: Implement `goldenhour.ts`**

`SearchAltitude(Body.Sun, observer, +1, dayStart, 2, 0)` for sunrise, `−1` for sunset, same with altitude `−6` for civil twilight. `sunsetMin = (civilSet − set)/6e4`, `sunriseMin = (rise − civilRise)/6e4` (both must come out positive; if a search returns `null` — event absent — return `null` for that event). `dayStart` = 00:00 UTC of `date`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter @nephos/engine test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(engine): golden-hour minutes via civil twilight"
```

---

### Task 2: Engine — scoring model

**Files:**
- Create: `packages/engine/src/sunsetscore.ts`
- Modify: `packages/engine/src/index.ts` (re-export)
- Test: `packages/engine/test/sunsetscore.test.ts`

**Interfaces:**
- Produces (Task 3):
  - `export const LOCAL_SUNSET_CONSTANTS = { HIGH_W: 60, HIGH_DAMP: 0.4, MID_W: 25, MID_DAMP: 0.5, LOW_PEN: 45, CLEAR_W: 15, HUM_SLOPE: 0.3, HUM_MIN: 0.7, HUM_MAX: 1.1, DUR_SLOPE: 0.2, DUR_BASE: 20 }`
  - `export interface CloudInputs { high: number; mid: number; low: number; humidity: number; goldenMinutes: number }` (high/mid/low/humidity in 0–1)
  - `export function scoreSunset(c: CloudInputs): number` — the spec's formula exactly, clamped 0–100, rounded to int.

- [ ] **Step 1: Write the failing tests** (bands, not single values — constants will be tuned by the user)

```ts
import { describe, it, expect } from 'vitest';
import { scoreSunset } from '../src/sunsetscore';

describe('scoreSunset', () => {
  it('clear sky (no cloud, 50% humidity) lands in a moderate band 15-45', () => {
    const s = scoreSunset({ high: 0, mid: 0, low: 0, humidity: 0.5, goldenMinutes: 30 });
    expect(s).toBeGreaterThanOrEqual(15);
    expect(s).toBeLessThanOrEqual(45);
  });

  it('thick high cloud with clear horizon is the spectacular case: 60-100', () => {
    const s = scoreSunset({ high: 0.8, mid: 0.1, low: 0, humidity: 0.5, goldenMinutes: 30 });
    expect(s).toBeGreaterThanOrEqual(60);
  });

  it('full overcast with heavy low cloud is a dull case: 0-30', () => {
    const s = scoreSunset({ high: 1, mid: 1, low: 1, humidity: 0.5, goldenMinutes: 30 });
    expect(s).toBeLessThanOrEqual(30);
  });

  it('high humidity lowers the score vs same cloud at 30% humidity', () => {
    const dry = scoreSunset({ high: 0.5, mid: 0.2, low: 0.1, humidity: 0.3, goldenMinutes: 30 });
    const wet = scoreSunset({ high: 0.5, mid: 0.2, low: 0.1, humidity: 0.9, goldenMinutes: 30 });
    expect(wet).toBeLessThan(dry);
  });

  it('long golden hour raises the score (DUR_SLOPE positive)', () => {
    const short = scoreSunset({ high: 0.5, mid: 0.2, low: 0.1, humidity: 0.5, goldenMinutes: 15 });
    const long = scoreSunset({ high: 0.5, mid: 0.2, low: 0.1, humidity: 0.5, goldenMinutes: 80 });
    expect(long).toBeGreaterThan(short);
  });

  it('clamps to [0,100] even with absurd inputs', () => {
    expect(scoreSunset({ high: 0, mid: 0, low: 0, humidity: 0, goldenMinutes: 500 })).toBeLessThanOrEqual(100);
    expect(scoreSunset({ high: 1, mid: 1, low: 1, humidity: 1, goldenMinutes: 1 })).toBeGreaterThanOrEqual(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @nephos/engine test`
Expected: FAIL — module missing.

- [ ] **Step 3: Implement `sunsetscore.ts`** exactly per the spec formula and constants.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter @nephos/engine test`
Expected: PASS (all engine tests). If a band fails, fix the FORMULA interpretation, not the test — and if the bands genuinely can't be met with the spec constants, ledger a ruling with the new constant values (the user tunes later anyway).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(engine): local sunset quality score model"
```

---

### Task 3: API — `sunsetlocal` provider + `scoreSource` wiring

**Files:**
- Create: `apps/api/src/lib/providers/sunsetlocal.ts`
- Modify: `apps/api/src/routes/sky.ts`, `apps/api/src/routes/events.ts`
- Test: `apps/api/test/sunsetlocal.test.ts`, `apps/api/test/app.test.ts` (add scoreSource cases)

**Interfaces:**
- Consumes: Task 2's `scoreSunset` + `LOCAL_SUNSET_CONSTANTS`; Task 1's `getGoldenHourMinutes`; existing `makeCache`.
- Produces (Task 4):
  - `export interface LocalSunset { sunsetScore: number | null; sunriseScore: number | null; source: 'local' | 'unavailable' }`
  - `export function getLocalSunset(day: string, lat: number, lon: number): Promise<LocalSunset>` — resolves always.
  - `/sky` and `/events` responses gain `scoreSource: 'sunsethue' | 'local' | 'unavailable'`.

- [ ] **Step 1: Write the failing tests**

`sunsetlocal.test.ts` — stub global `fetch` (Response objects, pattern from `openmeteo.test.ts`):
1. clear-sky day (all layers 0, humidity 75) → `sunsetScore` in 15–45, `source: 'local'`.
2. thick high cloud day (high 80, others 0, humidity 50) → `sunsetScore` ≥ 60.
3. fetch rejects → resolves `{ sunsetScore: null, sunriseScore: null, source: 'unavailable' }`.
4. cache: second identical call → fetch called once.

`app.test.ts` additions (openmeteo already mocked; also mock `sunsetlocal`):
5. no key → `/sky` returns `scoreSource: 'local'` and non-null sunsetScore (local stub).
6. `SUNSETHUE_API_KEY` set + sunsethue stubbed → `scoreSource: 'sunsethue'`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @nephos/api test`
Expected: FAIL — module missing / `scoreSource` undefined.

- [ ] **Step 3: Implement**

`sunsetlocal.ts`:
- Fetch Open-Meteo `hourly=cloud_cover_low,cloud_cover_mid,cloud_cover_high,relativehumidity_2m&timezone=auto&forecast_days=1` (10 s timeout, **no** retry needed — reuse a small local fetch; do NOT import openmeteo internals).
- Pick the index whose hour contains sunset: compute the day's UTC sunset time via `getGoldenHourMinutes` + `SearchAltitude` (re-export a `getSunEvents` helper from the engine if cleaner — your call, ledger it). If no sunset that day → `sunsetScore: null`; sunrise analog.
- `humidity` from `relativehumidity_2m` at the same hour /100; cloud layers /100.
- `scoreSunset({...})`; cache per (day, rounded lat/lon) 6 h, like SunsetHue; expose `__resetLocalSunsetForTests()`.

Route wiring (`sky.ts`, `events.ts`): if `sunsetHueConfigured()` → use `getSunsetHue` as today and `scoreSource = sunsetScore === null ? 'unavailable' : 'sunsethue'`; else `getLocalSunset` and map `source`. In `/events`, loop the local provider over `days` the same way as SunsetHue (sequential, cached).

- [ ] **Step 4: Run tests, then live smoke test**

Run: `pnpm --filter @nephos/api test` → PASS.
Start the API, `curl -s 'localhost:3001/sky?lat=45.41&lon=-75.7'` → expect `scoreSource: "local"` and a 0–100 `sunsetScore` (or `null` + `unavailable` if Open-Meteo is down — check the log line). Kill server.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(api): local sunset provider and scoreSource on /sky and /events"
```

---

### Task 4: Web — show the score source

**Files:**
- Modify: `apps/web/src/api.ts`, `apps/web/src/components/TodayCard.tsx`, `apps/web/src/components/SunsetStrip.tsx`

**Interfaces:**
- Consumes: `scoreSource` from Task 3.

- [ ] **Step 1: Implement**

`api.ts`: add `scoreSource: 'sunsethue' | 'local' | 'unavailable'` to `SkyResponse` and `EventsResponse` (events: one `scoreSource` for the whole `sunset` array).
`TodayCard.tsx`: next to the "Sunset score" value, a tiny muted label: `SunsetHue` when `scoreSource === 'sunsethue'`, `local model` when `'local'`; keep the existing "score unavailable" + key hint when null.
`SunsetStrip.tsx`: heading becomes "Next 7 days — sunset colors (local model)" / "(SunsetHue)" depending on `scoreSource` (pass it in as a prop).

- [ ] **Step 2: Build + manual verify**

Run: `pnpm --filter @nephos/web build` → green.
Start both dev servers; `curl -s localhost:5173/` serves; `curl -s 'localhost:5173/api/sky?lat=45.41&lon=-75.7'` shows `scoreSource` through the proxy. (Partner does the visual check + the accuracy eyeball against sunsethue.com.)

- [ ] **Step 3: Commit**

```bash
git add -A && git commit -m "feat(web): score source label in today card and sunset strip"
```

---

## Self-Review Notes

- **Spec coverage:** engine golden hour (T1), model+constants (T2), provider+scoreSource+fallback order (T3), web label (T4), keyless-never-throw (T3.1.3), tuning in one place (Global Constraints + T2). ✅
- **Review Focus → tests:** clear-sky band (T2.1), full overcast (T2.1), provider failure → unavailable (T3.1.3), polar no-event null (T1.1), key precedence (T3.1.6). ✅
- **Type consistency:** `LocalSunset.source` → routes map to `scoreSource`; web types mirror the API union. ✅
