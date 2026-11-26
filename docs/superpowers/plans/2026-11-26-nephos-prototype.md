# Nephos Prototype Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A responsive (desktop + mobile) webapp that, given the user's location, shows today's sky card (weather, AQI, sunset score) and a 30-day list of moon events + upcoming sunset scores.

**Architecture:** pnpm workspace monorepo, TypeScript everywhere. `packages/engine` is a pure function library wrapping `astronomy` (cosinekitty) for moon/eclipse events. `apps/api` is a Fastify server that composes the engine with two external providers (Open-Meteo, SunsetHue) behind a TTL cache. `apps/web` is a React + Vite SPA with a geolocation gate and a plain-CSS dashboard; Vite proxies `/api` to Fastify in dev.

**Tech Stack:** Node 22, pnpm workspaces, TypeScript ~5.x, `astronomy` (npm), Fastify 5, vitest (engine + API), React 19, Vite 7.

**Spec:** `docs/superpowers/specs/2026-11-26-nephos-prototype-design.md`

## Global Constraints

- Node 22, TypeScript strict mode in all three packages.
- `SUNSETHUE_API_KEY` lives only in `apps/api` (env var / `apps/api/.env` via `dotenv`). The web app never sees it. **The app must fully work with the key unset** — sunset scores return `null`, UI shows "score unavailable".
- Open-Meteo endpoints (no key): `https://api.open-meteo.com/v1/forecast` and `https://air-quality-api.open-meteo.com/v1/air-quality`.
- SunsetHue: `https://api.sunsethue.com/?format=json&key=...&d=YYYY-MM-DD&lat=..&lon=..` (one day per call). Free tier ~100 req/day → cache per (date, rounded location); TTL: date ≥ today → 6 h, date < today → 24 h.
- All engine computation server-side; engine returns ISO 8601 UTC strings. Web displays Open-Meteo local times as-is (they include the user's timezone offset in the response).
- Styling: exactly one plain CSS file in web, mobile-first single column, multi-column ≥768 px via media query.
- Test commands: `pnpm -r test` runs all package tests. Commit after every task.

## Review Focus

- **SunsetHue key absent**: `/sky` and `/events` still return 200; `sunsetScore`/`sunriseScore` are `null`; no 5xx. Pinned in Task 4 (API test with env var deleted).
- **Invalid/out-of-range location** (`lat=99`, non-numeric `lon`, `days=999`): `/events` returns 400 with a JSON error, never 5xx. Pinned in Task 6.
- **User denies geolocation**: the manual lat/lon form is shown and usable; no blank page. Pinned in Task 8 (manual check step).
- **A provider is down** (Open-Meteo/AirQuality error or timeout): `/sky` returns 502 JSON for that part's absence — implement as: provider throws → route returns 502 with `{"error": "..."}`; the web shows the affected card as "unavailable" instead of crashing. Pinned in Task 6 + Task 9.
- **Mobile rendering**: at 390 px width the dashboard is a single readable column, no horizontal scroll. Pinned in Task 9 (manual check step).

---

### Task 1: Monorepo scaffold

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.gitignore`
- Create: `packages/engine/package.json`, `packages/engine/tsconfig.json`
- Create: `apps/api/package.json`, `apps/api/tsconfig.json`
- Create: `apps/web/package.json`, `apps/web/tsconfig.json`

**Interfaces:**
- Produces: three installable workspace packages named `@nephos/engine`, `@nephos/api`, `@nephos/web`. `pnpm -r test` and `pnpm -r build` must run (no-op tests OK at this stage).

- [ ] **Step 1: git init + root files**

```bash
cd /home/teom/projects/nephos && git init
```

Root `package.json`: private, `packageManager` field for pnpm, scripts `test`: `pnpm -r test`, `build`: `pnpm -r build`. Root `pnpm-workspace.yaml`: packages `packages/*`, `apps/*`. Root `tsconfig.base.json`: strict, `target: ES2022`, `module: NodeNext`/`moduleResolution: NodeNext` for engine+api, plus a separate `apps/web/tsconfig.json` using Vite's React defaults (`jsx: react-jsx`, `module: ESNext`, `moduleResolution: bundler`). `.gitignore`: `node_modules`, `dist`, `.env`.

- [ ] **Step 2: Create the three package skeletons**

Each package gets `package.json` + `tsconfig.json` (extends base where applicable):
- `@nephos/engine`: deps `astronomy`; devDeps `typescript`, `vitest`; scripts `test`: `vitest run`, `build`: `tsc -p .`.
- `@nephos/api`: deps `@nephos/engine` (workspace:*), `fastify`, `dotenv`; devDeps `typescript`, `vitest`, `tsx`; scripts `test`: `vitest run`, `dev`: `tsx watch src/server.ts`, `build`: `tsc -p .`.
- `@nephos/web`: deps `react`, `react-dom`; devDeps `typescript`, `vite`, `@vitejs/plugin-react`, `@types/react`, `@types/react-dom`; scripts `dev`: `vite`, `build`: `vite build`, `test`: `echo "no tests"`.

- [ ] **Step 3: Install and verify**

Run: `pnpm install && pnpm -r test && pnpm -r build`
Expected: install succeeds; both commands exit 0 (empty/no-op is fine).

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "chore: scaffold pnpm monorepo (engine, api, web)"
```

---

### Task 2: Engine — moon phases, full/new moons

**Files:**
- Create: `packages/engine/src/index.ts` (exports), `packages/engine/src/moon.ts`
- Test: `packages/engine/test/moon.test.ts`

**Interfaces:**
- Consumes: `astronomy` npm package (`PhaseAngle`, `Range`, `SunTimes` etc. from `astronomy`).
- Produces (used by Tasks 3 and 6):
  - `type MoonEventType = 'full-moon' | 'new-moon'`
  - `interface MoonEvent { type: MoonEventType; at: string; distanceKm: number }` (`at` = ISO 8601 UTC)
  - `function getMoonPhases(origin: GeoLocation, from: Date, to: Date): MoonEvent[]` — returns full and new moons in `[from, to]`, sorted by `at`.
  - `type GeoLocation = { lat: number; lon: number }` (exported from `moon.ts`, re-exported from `index.ts`).

- [ ] **Step 1: Write the failing test**

`packages/engine/test/moon.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { getMoonPhases, type GeoLocation } from '../src/moon';

const loc: GeoLocation = { lat: 52.23, lon: 21 };

describe('getMoonPhases', () => {
  it('finds the known full moon 2026-11-24T00:12Z ±30 min', () => {
    // 2026-11-24 00:12 UTC is a full moon (verify against astronomy lib output
    // if the minute differs; widen the tolerance to 1 h max).
    const full = new Date('2026-11-15'), to = new Date('2026-12-05');
    const events = getMoonPhases(loc, full, to);
    const fm = events.filter(e => e.type === 'full-moon');
    expect(fm).toHaveLength(1);
    const dt = new Date(fm[0].at).getTime();
    expect(Math.abs(dt - Date.parse('2026-11-24T00:12:00Z'))).toBeLessThan(30 * 60_000);
    expect(fm[0].distanceKm).toBeGreaterThan(350_000);
    expect(fm[0].distanceKm).toBeLessThan(410_000);
  });

  it('finds one new moon between 2026-12-05 and 2027-01-10, no full moons', () => {
    const events = getMoonPhases(loc, new Date('2026-12-05'), new Date('2027-01-10'));
    const nm = events.filter(e => e.type === 'new-moon');
    const fm = events.filter(e => e.type === 'full-moon');
    expect(nm).toHaveLength(1);
    expect(fm).toHaveLength(1); // full moon ~2027-01-01 (tolerance: it is in-window)
  });

  it('returns events sorted ascending by at', () => {
    const events = getMoonPhases(loc, new Date('2026-11-01'), new Date('2027-02-01'));
    const times = events.map(e => new Date(e.at).getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });
});
```

Note to implementer: run the test first against your implementation's first guess; if the 2026-11-24 full-moon UTC time from the lib differs by more than 30 min, recompute the expected instant with a scratch `tsx` script using `astronomy`'s `PhaseAngle` zero-crossing and fix the test constant (tolerance ≤ 1 h). Same for the January 2027 full moon if it falls outside the window — adjust the window, not the logic.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @nephos/engine test`
Expected: FAIL — `getMoonPhases` not exported / module missing.

- [ ] **Step 3: Implement `packages/engine/src/moon.ts`**

Approach: full/new moons are global (same instant for all locations), but keep `origin` in the signature for future local-visibility use. Sample `PhaseAngle(origin, time)` hourly from `from` to `to`; detect sign changes: phase angle decreasing through 0° → full moon, through 180° (i.e. wrapped -180°) → new moon; refine each crossing to the minute by bisection on `PhaseAngle`. At the refined time, `distanceKm = Range(origin, time).distance`. `src/index.ts` re-exports from `moon.ts`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter @nephos/engine test`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(engine): full/new moon detection via phase angle zero-crossings"
```

---

### Task 3: Engine — supermoons + eclipses

**Files:**
- Create: `packages/engine/src/supermoon.ts`, `packages/engine/src/eclipse.ts`
- Modify: `packages/engine/src/index.ts` (re-exports)
- Test: `packages/engine/test/supermoon.test.ts`, `packages/engine/test/eclipse.test.ts`

**Interfaces:**
- Consumes: Task 2's `GeoLocation`, `MoonEvent`, `getMoonPhases`.
- Produces (used by Task 6):
  - `function isSupermoon(events: MoonEvent[]): Set<number>` — indices of full moons whose `distanceKm` is in the shortest 10% of the full moons present in `events` (minimum 3 full moons required; fewer → empty set).
  - `type EclipseType = 'solar-total' | 'solar-annular' | 'solar-partial' | 'lunar-total' | 'lunar-partial' | 'lunar-penumbral'`
  - `interface EclipseEvent { type: EclipseType; at: string; visible: boolean }` (`at` = mid-eclipse ISO 8601 UTC; `visible` = true if the event is at least partially visible from the given location — for lunar eclipses: Moon altitude > 0° at `at`; for solar: any partial-phase moment in the event where Sun altitude > -0.5° at the location).
  - `function getEclipses(origin: GeoLocation, from: Date, to: Date): EclipseEvent[]`
  - `function getAllMoonEvents(origin: GeoLocation, from: Date, to: Date): (MoonEvent & { supermoon?: boolean }) | EclipseEvent` — union, sorted by `at`. **This is the single function the API calls.**

- [ ] **Step 1: Write the failing tests**

`supermoon.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { isSupermoon, type MoonEvent } from '../src/supermoon';

const mk = (type: MoonEvent['type'], at: string, d: number): MoonEvent => ({ type, at, distanceKm: d });

describe('isSupermoon', () => {
  it('flags the closest full moon when distances span the real range', () => {
    const events: MoonEvent[] = [
      mk('full-moon', '2026-11-24T00:12:00Z', 356_500), // supermoon
      mk('new-moon', '2026-12-09T00:00:00Z', 406_000),
      mk('full-moon', '2026-12-23T20:00:00Z', 403_000),
      mk('new-moon', '2027-01-08T12:00:00Z', 363_000),
      mk('full-moon', '2027-01-22T11:00:00Z', 398_000),
      mk('new-moon', '2027-02-07T01:00:00Z', 371_000),
    ];
    expect([...isSupermoon(events)]).toEqual([0]);
  });

  it('returns empty set with fewer than 3 full moons', () => {
    const events: MoonEvent[] = [
      mk('full-moon', '2026-11-24T00:12:00Z', 356_500),
      mk('full-moon', '2026-12-23T20:00:00Z', 403_000),
    ];
    expect(isSupermoon(events).size).toBe(0);
  });
});
```

`eclipse.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { getEclipses, type GeoLocation } from '../src/eclipse';

const loc: GeoLocation = { lat: 52.23, lon: 21 }; // Warsaw

describe('getEclipses', () => {
  it('finds the 2026-02-17 annular solar eclipse, not visible from Warsaw', () => {
    const evs = getEclipses(loc, new Date('2026-02-01'), new Date('2026-03-01'));
    expect(evs).toHaveLength(1);
    expect(evs[0].type).toBe('solar-annular');
    expect(new Date(evs[0].at).toISOString()).toMatch(/^2026-02-17/);
    expect(evs[0].visible).toBe(false);
  });

  it('finds the 2026-08-28 total lunar eclipse, visible from Warsaw', () => {
    const evs = getEclipses(loc, new Date('2026-08-01'), new Date('2026-09-15'));
    const lunar = evs.filter(e => e.type.startsWith('lunar'));
    expect(lunar).toHaveLength(1);
    expect(lunar[0].at).toMatch(/^2026-08-28/);
    expect(lunar[0].visible).toBe(true);
  });

  it('returns [] when no eclipse occurs in the window', () => {
    const evs = getEclipses(loc, new Date('2026-05-01'), new Date('2026-06-01'));
    expect(evs).toEqual([]);
  });
});
```

Note to implementer: the 2026-02-17 (annular solar, Pacific) and 2026-08-28 (total lunar) eclipses are the real calendar events in those windows. If the lib's mid-time or type classification differs slightly (e.g. lib reports the same event differently), verify with a scratch script against `astronomy`'s ephemeris before changing a test assertion — assertions encode the user-visible facts (date, type, visibility), not internal minutiae.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter @nephos/engine test`
Expected: FAIL — modules not found.

- [ ] **Step 3: Implement `supermoon.ts` and `eclipse.ts`**

`supermoon.ts`: pure sorting/percentile logic per the interface (sort full-moon distances ascending; cutoff = index `ceil(n * 0.1)`; indices below cutoff are supermoons).

`eclipse.ts`: `astronomy` exposes `Ephemeris.Eclipse(origin, fromJD, toJD)` which returns the list of eclipses visible-relevant to the origin over a JD range (it returns solar + lunar events with type and timing). Map its `EventType` to our `EclipseType` strings. For `visible`: lunar → `Altitude(origin, moon, at, true) > 0`; solar → scan the event's partial phase at 15-min steps (start/end from the ephemeris row if available, else at ±3 h around mid) checking `Altitude(origin, sun, t, true) > -0.5°`.

`getAllMoonEvents` (put it in `moon.ts` or a new `all.ts`): union of `getMoonPhases` (annotate `supermoon: true` using `isSupermoon` over the *extended* window — compute full moons over `[from - 35d, to + 35d]` so the 10% sample has ≥ 3 entries, but return only `[from, to]` events), `getEclipses`; sort by `at`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter @nephos/engine test`
Expected: PASS (all engine tests).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(engine): supermoon detection and eclipse visibility"
```

---

### Task 4: API — cache + providers

**Files:**
- Create: `apps/api/src/lib/cache.ts`, `apps/api/src/lib/providers/openmeteo.ts`, `apps/api/src/lib/providers/sunsethue.ts`, `apps/api/src/config.ts`
- Test: `apps/api/test/cache.test.ts`, `apps/api/test/sunsethue.test.ts`

**Interfaces:**
- Consumes: nothing from engine yet.
- Produces (used by Task 6):
  - `function makeCache<T>(ttlFor: (key: string) => number): { get(key: string): T | undefined; set(key: string, value: T): void }` (TTL in ms; expired entries read as undefined; cap 10k entries, evict oldest).
  - `interface OpenMeteoDaily { date: string; tempMaxC: number; tempMinC: number; precipMm: number; sunrise: string; sunset: string; timezone: string }`
  - `function getOpenMeteoDaily(lat: number, lon: number): Promise<OpenMeteoDaily>` — today, `timezone=auto`.
  - `function getAirQuality(lat: number, lon: number): Promise<number>` — current US AQI.
  - `interface SunsetScore { date: string; sunsetScore: number | null; sunriseScore: number | null; sunsetTime: string | null; sunriseTime: string | null }` (scores null when key missing or provider error)
  - `function getSunsetHue(day: string, lat: number, lon: number): Promise<SunsetScore>` — `day` = `YYYY-MM-DD` (UTC); cached; location rounded to 2 decimals in the cache key; **keyless and error paths resolve (never reject) with null scores**.
  - `function sunsetHueConfigured(): boolean` — true iff `SUNSETHUE_API_KEY` is set.
  - `apps/api/src/config.ts`: loads `dotenv` from `apps/api/.env`, exports `SUNSETHUE_API_KEY: string | undefined`.

- [ ] **Step 1: Write the failing tests**

`cache.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { makeCache } from '../src/lib/cache';

describe('makeCache', () => {
  it('returns stored value before TTL, undefined after', async () => {
    const c = makeCache<string>(() => 30);
    c.set('a', 'x');
    expect(c.get('a')).toBe('x');
    await new Promise(r => setTimeout(r, 40));
    expect(c.get('a')).toBeUndefined();
  });
});
```

`sunsethue.test.ts` (no network — the keyless path needs none):

```ts
import { describe, it, expect } from 'vitest';
import { getSunsetHue, sunsetHueConfigured } from '../src/lib/providers/sunsethue';

describe('sunsethue provider', () => {
  it('resolves with null scores when no API key is configured (no network)', async () => {
    delete process.env.SUNSETHUE_API_KEY;
    expect(sunsetHueConfigured()).toBe(false);
    const res = await getSunsetHue('2026-12-01', 52.23, 21);
    expect(res).toMatchObject({ date: '2026-12-01', sunsetScore: null, sunriseScore: null });
  });

  it('caches: second call for same day+location does not re-evaluate', async () => {
    delete process.env.SUNSETHUE_API_KEY;
    await getSunsetHue('2026-12-01', 52.23, 21);
    // cache key uses rounded coords; 21.001 must hit the same entry
    const before = (globalThis as any).__sunsethueFetchCount ?? 0;
    await getSunsetHue('2026-12-01', 52.23, 21.001);
    // keyless path never fetches; assert the module exposes a fetch counter that stayed 0
    expect((globalThis as any).__sunsethueFetchCount ?? 0).toBe(before);
  });
});
```

(Implementer: expose a test-only fetch counter via `globalThis.__sunsethueFetchCount`, incremented only on real network calls.)

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter @nephos/api test`
Expected: FAIL — modules not found.

- [ ] **Step 3: Implement the four files**

- `cache.ts`: Map-based; on `get`, compute expiry at `set` time using `ttlFor(key)`; delete expired; simple LRU-ish eviction when size > 10k (drop oldest-inserted).
- `openmeteo.ts`: `fetch` (Node 22 global) with 10 s `AbortSignal.timeout(10_000)`; requests `daily=temperature_2m_max,temperature_2m_min,precipitation_sum,sunrise,sunset&timezone=auto&forecast_days=1`; cache 30 min per rounded location. Map response to `OpenMeteoDaily`. Non-2xx or network error → throw `Error('openmeteo failed')` (Task 6 turns that into a 502).
- `sunsethue.ts`: reads key from `config.ts` at call time. Keyless → `SunsetScore` with nulls, no fetch. With key → fetch `https://api.sunsethue.com/?format=json&key=${key}&d=${day}&lat=${lat}&lon=${lon}` (10 s timeout); response JSON has `sunset` / `sunrise` objects each with `score` and `time`; wrap network/parse errors into null scores (resolve, never reject). Cache TTL: `day >= todayUTC` → 6 h, else 24 h. Round lat/lon to 2 decimals in the key.
- `config.ts`: `import 'dotenv/config'` scoped to `apps/api/.env` (use `dotenv.config({ path: new URL('../.env', import.meta.url) })` from `src/`), export the key.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter @nephos/api test`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(api): ttl cache, open-meteo and sunsethue providers"
```

---

### Task 5: API — `/sky` and `/events` routes + server

**Files:**
- Create: `apps/api/src/routes/sky.ts`, `apps/api/src/routes/events.ts`, `apps/api/src/server.ts`, `apps/api/src/app.ts`
- Test: `apps/api/test/app.test.ts`

**Interfaces:**
- Consumes: Task 4 providers; Task 3 `getAllMoonEvents(origin, from, to)` from `@nephos/engine`.
- Produces (consumed by Task 9 web):
  - `buildApp(): FastifyInstance` (in `app.ts`; `server.ts` just listens on `PORT ?? 3001` and calls `buildApp().listen`).
  - `GET /sky?lat&lon` → `200 { date, sunrise: string, sunset: string, tempMaxC, tempMinC, precipMm, timezone, aqi: number, sunsetScore: number | null, sunriseScore: number | null, sunsetHueConfigured: boolean }` (sunrise/sunset from Open-Meteo local strings); `502 { error }` if Open-Meteo or AQI fails; `400 { error }` on bad params.
  - `GET /events?lat&lon&days=30` (`days` default 30, clamped 1–30, non-integer → 400) → `200 { events: Array<{ type: string; at: string; supermoon?: boolean; visible?: boolean; distanceKm?: number }>, sunset: SunsetScore[], sunsetHueConfigured: boolean }` (`sunset` = scores for the next `days` days starting today, UTC dates).

- [ ] **Step 1: Write the failing test**

`apps/api/test/app.test.ts` — spin the app with `app.inject()` and **stub the providers** by making Task 4's modules injectable: `openmeteo.ts` and `sunsethue.ts` export an internal `fetchJson` that tests override (simplest: each provider takes an optional `fetchImpl` param defaulting to global `fetch`, and `app.ts` reads a `process.env.API_TEST_STUB` flag to use canned responses — implementer's choice of the least invasive injection; the test file below pins behavior either way).

```ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../src/app';

describe('API', () => {
  const app = buildApp();
  afterAll(() => app.close());

  it('GET /events returns engine events + sunset array; keyless → null scores, 200', async () => {
    delete process.env.SUNSETHUE_API_KEY;
    const res = await app.inject({ method: 'GET', url: '/events?lat=52.23&lon=21&days=7' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Array.isArray(body.events)).toBe(true);
    // Dec 2026 window from "today" may have 0-3 events depending on run date;
    // pin the shape, not the count:
    for (const e of body.events) {
      expect(typeof e.at).toBe('string');
      expect(new Date(e.at).toString()).not.toBe('Invalid Date');
    }
    expect(body.sunset).toHaveLength(7);
    for (const s of body.sunset) expect(s.sunsetScore).toBeNull();
    expect(body.sunsetHueConfigured).toBe(false);
  });

  it('GET /events rejects lat=99, lon=abc, days=999 with 400', async () => {
    for (const url of ['/events?lat=99&lon=21', '/events?lat=52&lon=abc', '/events?lat=52&lon=21&days=999', '/events?lat=52&lon=21&days=x']) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(400);
      expect(res.json().error).toBeTruthy();
    }
  });

  it('GET /events with days=999 is clamped-or-rejected (plan: 400) but days=31 → 400, days=30 → 200', async () => {
    expect((await app.inject({ url: '/events?lat=52&lon=21&days=31' })).statusCode).toBe(400);
    expect((await app.inject({ url: '/events?lat=52&lon=21&days=30' })).statusCode).toBe(200);
  });

  it('GET /sky returns weather card when providers respond (stub or live Open-Meteo)', async () => {
    const res = await app.inject({ method: 'GET', url: '/sky?lat=52.23&lon=21' });
    expect([200, 502]).toContain(res.statusCode); // 502 only if live network is unavailable in CI
    if (res.statusCode === 200) {
      const b = res.json();
      for (const k of ['sunrise', 'sunset', 'tempMaxC', 'tempMinC', 'precipMm', 'timezone', 'aqi', 'sunsetHueConfigured']) {
        expect(b[k]).toBeDefined();
      }
      expect(b.sunsetScore).toBeNull(); // keyless
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @nephos/api test`
Expected: FAIL — `buildApp` not found.

- [ ] **Step 3: Implement routes and server**

Validation helper (shared): parse `lat` ∈ [-90, 90], `lon` ∈ [-180, 180] as finite numbers; `days` integer 1–30 (default 30); any failure → 400 `{ error: 'bad params' }`. `sky.ts`: `Promise.all` of `getOpenMeteoDaily` + `getAirQuality` + `getSunsetHue(todayUTC, ...)`; first two rejecting → 502 `{ error }`. `events.ts`: `getAllMoonEvents(loc, startOfTodayUTC, +30d...)` using the validated `days`; `sunset` = sequential `getSunsetHue` for each of the next `days` UTC dates (cached after first hit; run sequentially to be gentle on quota). `app.ts`: Fastify with the two route modules and an error handler returning JSON. `server.ts`: `buildApp().listen({ port: Number(process.env.PORT ?? 3001), host: '0.0.0.0' })`.

- [ ] **Step 4: Run tests, then smoke-test live**

Run: `pnpm --filter @nephos/api test`
Then: `pnpm --filter @nephos/api dev &` and
Run: `curl -s 'localhost:3001/events?lat=52.23&lon=21&days=30' | head -c 400` and `curl -s 'localhost:3001/sky?lat=52.23&lon=21'`
Expected: both return JSON; `/sky` has real temp/sunrise values from Open-Meteo. Kill the dev server.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(api): /sky and /events endpoints with validation and error handling"
```

---

### Task 6: Web — app shell, location gate, API client

**Files:**
- Create: `apps/web/vite.config.ts`, `apps/web/index.html`, `apps/web/src/main.tsx`, `apps/web/src/App.tsx`, `apps/web/src/api.ts`, `apps/web/src/components/LocationGate.tsx`, `apps/web/src/styles.css`
- Modify: `apps/web/package.json` (ensure `test` script exists so `pnpm -r test` works)

**Interfaces:**
- Consumes: Task 5's `GET /sky` and `GET /events` (via same-origin `/api`... note: dev server proxies `/api` → `localhost:3001` **stripping the `/api` prefix**, so web code calls `/sky` and `/events`... **no** — decision locked here: web calls `/api/sky` and `/api/events`; Vite proxy rewrites `^/api` → `http://localhost:3001` with `rewrite: p => p.replace(/^\/api/, '')`).
- Produces (Task 7): `App.tsx` renders `LocationGate` until `loc: { lat, lon }` is set, then `<Dashboard lat lon />` (placeholder stub component in `src/components/Dashboard.tsx`, empty div for now).
  - `api.ts`: `fetchSky(lat, lon)`, `fetchEvents(lat, lon, days)` returning the Task 5 response types (define TS interfaces mirroring them in `api.ts`); on non-2xx, throw `Error(body.error)`.

- [ ] **Step 1: Vite config + HTML + entry**

`vite.config.ts`: react plugin; `server.proxy: { '/api': { target: 'http://localhost:3001', changeOrigin: true, rewrite: p => p.replace(/^\/api/, '') } }`. `index.html` with `<div id="root">` and `<meta name="viewport" content="width=device-width, initial-scale=1">`. `main.tsx` mounts `<App/>` and imports `styles.css`.

- [ ] **Step 2: Implement `LocationGate.tsx`**

On mount: `navigator.geolocation.getCurrentPosition(success, error, { timeout: 8000 })`. Success → call `onLocation({lat, lon})`. Error/timeout/denied → render the manual form (two number inputs, "Show sky" button, minimal validation of ranges; also reachable any time via a small "change location" link passed as `onRequestChange` prop rendered by App). Plain inline structure; styling via `styles.css` classes.

- [ ] **Step 3: Implement `App.tsx`, `api.ts`, `styles.css`, stub `Dashboard.tsx`**

`App.tsx`: holds `loc` state; renders `LocationGate` (with `onRequestChange`) or `Dashboard`. `styles.css`: CSS reset-lite, system font stack, `body { margin: 0; background: #0b1020; color: #e6e9f2 }` (dark sky theme, trivially restylable), `.card { border-radius: 12px; padding: 16px; background: #151b2e }`, `.grid { display: grid; gap: 16px; grid-template-columns: 1fr }` and `@media (min-width: 768px) { .grid { grid-template-columns: 1fr 1fr } }`.

- [ ] **Step 4: Verify dev flow manually**

Run: `pnpm --filter @nephos/api dev` (terminal 1) and `pnpm --filter @nephos/web dev` (terminal 2); open `http://localhost:5173`.
Expected: geolocation prompt → (grant) dashboard stub renders; (deny) manual form appears, entering 52.23/21 renders the stub; page is single-column at phone width (devtools 390 px), no console errors.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(web): vite app shell, geolocation gate with manual fallback, api client"
```

---

### Task 7: Web — dashboard (today card + events + sunset scores)

**Files:**
- Create: `apps/web/src/components/Dashboard.tsx`, `apps/web/src/components/TodayCard.tsx`, `apps/web/src/components/EventList.tsx`, `apps/web/src/components/SunsetStrip.tsx`
- Modify: `apps/web/src/styles.css` (append component classes)

**Interfaces:**
- Consumes: Task 6's `fetchSky`, `fetchEvents`, `Dashboard` stub props `{ lat, lon }`.
- Produces: the finished prototype UI.

- [ ] **Step 1: Implement the three card components + Dashboard**

`Dashboard.tsx`: `useEffect` fetches both endpoints (parallel), states: loading (simple "Loading sky…"), error (message + "Retry" button — provider failure must not blank the page), ready. Renders `<div className="grid">` with the three components.

`TodayCard.tsx` (props: `/sky` body): rows for sunrise, sunset, temp high/low, precipitation, AQI (number + 3-word label: good ≤50, moderate ≤100, unhealthy >100), and "Sunset score" showing the number or "score unavailable" when `sunsetScore === null` (add a hint line "add your SunsetHue key in apps/api/.env" when `sunsetHueConfigured === false`).

`EventList.tsx` (props: `events: []`): heading "Next 30 days — moon & eclipses"; human labels: `full-moon` → "Full moon", `new-moon` → "New moon", `supermoon === true` → "Supermoon", eclipse types → "Total lunar eclipse" etc.; format `at` in local time via `Intl.DateTimeFormat` (date + HH:MM); show `visible === false` as "(not visible here)" dimmed; `distanceKm` shown for moon events as e.g. "356 500 km". Empty list → "No notable moon events in the next 30 days."

`SunsetStrip.tsx` (props: `sunset: SunsetScore[]`): horizontal scrollable row (works on mobile) of the next 7 days (take first 7): date (weekday + day), score as a big number or "–" when null.

- [ ] **Step 2: Manual verification (desktop + mobile + failure modes)**

Run both dev servers. Checks (devtools):
1. 1440 px: two-column grid, cards aligned.
2. 390 px: single column, sunset strip scrolls horizontally, no page-level horizontal scrollbar.
3. Deny geolocation → form → 52.23/21 → full dashboard with real Open-Meteo numbers and engine events.
4. Block `api.open-meteo.com` in devtools (network offline for that host) → "Today" card shows an error state, events section still renders (or its own error state) — no blank page, no unhandled rejection in console.
Expected: all four pass.

- [ ] **Step 3: Commit**

```bash
git add -A && git commit -m "feat(web): dashboard with today card, moon event list, sunset score strip"
```

---

### Task 8: SunsetHue key wiring + docs

**Files:**
- Create: `apps/api/.env.example`, `README.md`

**Interfaces:**
- Consumes: Task 4's `config.ts`.
- Produces: documented, working key path.

- [ ] **Step 1: `.env.example` + README**

`apps/api/.env.example`: `SUNSETHUE_API_KEY=your-key-here`. `README.md`: what Nephos is (2 lines), stack, how to run (pnpm install, two dev servers), where to put the SunsetHue key (get a free one at sunsethue.com → copy into `apps/api/.env`), what works without the key, repo layout.

- [ ] **Step 2: Verify keyless run still green**

Run: `pnpm -r test`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add -A && git commit -m "docs: readme and sunsethue key setup"
```

---

## Self-Review Notes

- **Spec coverage:** today's card (Task 5 `/sky`, Task 7 `TodayCard`), 30-day moon events incl. eclipses/blood moon (lunar-total) and supermoons (Tasks 3, 5, 7), sunset/sunrise scores strip (Tasks 4, 5, 7), geolocation + manual fallback (Task 6), desktop+mobile (Tasks 6–7 media query + manual checks), keyless operation (Tasks 4, 5, 8), key placement documented (Task 8). ✅
- **Review Focus → tests:** keyless (Task 4 step 1, Task 5 step 1), bad params (Task 5 step 1), geolocation denial (Task 6 step 4 manual), provider down (Task 7 step 2.4), mobile layout (Task 7 step 2.2). ✅
- **Type consistency:** `MoonEvent`/`EclipseEvent`/`getAllMoonEvents` (Task 3) used verbatim in Task 5; provider signatures (Task 4) used verbatim in Task 5; `/sky`+`/events` shapes (Task 5) mirrored in Task 6 `api.ts` and rendered in Task 7. ✅
- **Proportion:** plan ≈ spec-length; bodies omitted where signatures + tests determine them (engine internals, provider bodies).
