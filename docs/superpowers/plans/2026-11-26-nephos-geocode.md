# Nephos Geocode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users find their location by typing a place name, replacing the manual lat/lon form.

**Architecture:** New keyless Open-Meteo geocoding provider + `GET /geocode` route in `apps/api` (cached, 30-day TTL); `LocationGate` in `apps/web` gains a search box that lists up to 5 matches to click.

**Tech Stack:** same as prototype — Fastify, React + Vite, vitest, `makeCache`.

**Spec:** `docs/superpowers/specs/2026-11-26-nephos-geocode-design.md`

## Global Constraints

- Node 22, TypeScript strict, pnpm workspaces. Tests: `pnpm -r test`; builds: `pnpm -r build` (must stay green — web build runs `tsc --noEmit`).
- Geocoding endpoint: `https://geocoding-api.open-meteo.com/v1/search?name=<q>&count=5&language=en&format=json`. No API key.
- 30-day TTL cache keyed by lowercased+trimmed query, via existing `makeCache`.
- Commit after every task.

## Review Focus

- **Empty/whitespace `q`** → 400 JSON, not 502. Pinned in Task 1 test.
- **Geocoder returns no matches** (e.g. `q=qqqqzzzz`) → 200 with `{ results: [] }`, web shows the "no place found" message. Pinned in Task 1 test (shape) + Task 2 manual check.
- **Geocoding API down** → 502 JSON from `/geocode`; web search box shows an error line, geolocation/manual flow unaffected. Pinned in Task 1 test (mocked fetch failure).
- **Special characters / long garbage in `q`** → URL-encoded server-side, no 500, no crash in web. Pinned in Task 1 test (`q=<>&"`).

---

### Task 1: API — geocoding provider + `/geocode` route

**Files:**
- Create: `apps/api/src/lib/providers/geocoding.ts`, `apps/api/src/routes/geocode.ts`
- Modify: `apps/api/src/app.ts` (register route)
- Test: `apps/api/test/geocode.test.ts`

**Interfaces:**
- Consumes: `makeCache` from `src/lib/cache.ts`.
- Produces (Task 2):
  - `GET /geocode?q=<name>` → `200 { results: Array<{ name, admin1, country, lat, lon }> }` (fields `admin1`/`country` may be `null`); `400 { error }` on empty `q`; `502 { error }` on provider failure.

- [ ] **Step 1: Write the failing tests**

`apps/api/test/geocode.test.ts` — use `app.inject()` like `app.test.ts`; mock the geocoding provider with `vi.mock` (same pattern as openmeteo in `app.test.ts`). Cases:
1. `GET /geocode?q=toronto` → 200, `results` array of objects each having `name`/`lat`/`lon` numbers; `admin1`/`country` strings-or-null. (Stub returns two fake matches.)
2. `GET /geocode` and `GET /geocode?q=%20%20` → 400 with `error`.
3. `GET /geocode?q=qqqqzzzz` with stub returning `[]` → 200, `{ results: [] }`.
4. `q=qqqqzzzz` triggers exactly one provider call, second identical request triggers none (cache): stub with a call counter.
5. Provider rejecting → 502 with `error`.
6. `GET /geocode?q=<>&"` (URL-encoded) → 200 (stub receives the decoded query) — proves `encodeURIComponent` is applied.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @nephos/api test`
Expected: FAIL — `/geocode` unknown route (404) / module missing.

- [ ] **Step 3: Implement**

`geocoding.ts`: `export interface GeocodeMatch { name: string; admin1: string | null; country: string | null; lat: number; lon: number }`; `export async function geocode(q: string): Promise<GeocodeMatch[]>` — fetch with 10 s timeout, `AbortSignal.timeout`, `encodeURIComponent(q)`, map `results[]` → `GeocodeMatch` (drop `id`/`elevation`/etc.); cache under key `geo:<lowercased-trimmed q>` with 30-day TTL (the cache's `ttlFor` returns `30 * 86_400_000`); non-2xx throws `Error('geocoding failed: HTTP <status>')`.
`geocode.ts` route: trim `q`; empty → 400 `{ error: 'q is required' }`; call provider in try/catch → 502 `{ error: 'geocoding provider failed' }`; else `{ results }`. Register in `app.ts`.

- [ ] **Step 4: Run tests, then live smoke test**

Run: `pnpm --filter @nephos/api test` → PASS.
Then start the API and `curl -s 'localhost:3001/geocode?q=warsaw'` → real JSON containing Warsaw, Poland (~52.23, 21.01). Kill the server.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(api): /geocode route backed by open-meteo geocoding"
```

---

### Task 2: Web — search box in LocationGate

**Files:**
- Modify: `apps/web/src/api.ts`, `apps/web/src/components/LocationGate.tsx`, `apps/web/src/styles.css`

**Interfaces:**
- Consumes: Task 1's `/geocode` (web calls `/api/geocode?q=...`).
- Produces: `LocationGate` search UI; no changes to `App.tsx` (still `onLocation({ lat, lon })`).
  - `api.ts`: `export interface GeocodeResult { name: string; admin1: string | null; country: string | null; lat: number; lon: number }`; `export function fetchGeocode(q: string): Promise<{ results: GeocodeResult[] }>`.

- [ ] **Step 1: Implement**

`api.ts`: add `GeocodeResult` + `fetchGeocode` (same `getJson` helper; throws `Error(body.error)` on non-2xx — already the helper's behavior).
`LocationGate.tsx`: replace the manual lat/lon form with a search form: text input + "Search" button; on submit call `fetchGeocode`; states: idle / searching ("Searching…") / results (up to 5 `<button>` rows labeled `Name, Admin1, Country` with empty parts omitted) / none ("No place found — try a bigger or more specific name.") / error (provider message). Clicking a match calls `onLocation({ lat, lon })`. Remove the old lat/lon inputs and their validation (the geocoder replaces them).
`styles.css`: `.search-list` (stacked full-width buttons, `.card` styling), reuse `.muted`/`.error`.

- [ ] **Step 2: Build + manual verification**

Run: `pnpm --filter @nephos/web build` → tsc + vite build pass.
Start both dev servers; headless check: `curl -s localhost:5173/` serves the app; `curl -s 'localhost:5173/api/geocode?q=kobe'` returns matches through the proxy. (No browser automation in this environment — the partner does the visual pass: type a name, see the list, click, dashboard loads; also the no-results case with a gibberish name.)

- [ ] **Step 3: Commit**

```bash
git add -A && git commit -m "feat(web): place-name search in location gate"
```

---

## Self-Review Notes

- **Spec coverage:** route + cache + 400/502 (Task 1), search box replacing lat/lon form (Task 2), geolocation-first unchanged (no App.tsx change), display label format (Task 2 step 1). ✅
- **Review Focus → tests:** empty q (Task 1.2), no matches (Task 1.3 + Task 2 manual), provider down (Task 1.5), special chars (Task 1.6). ✅
- **Type consistency:** `GeocodeMatch` (API) ↔ `GeocodeResult` (web) mirror each other; both `{ name, admin1, country, lat, lon }`. ✅
