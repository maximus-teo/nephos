# Nephos Prototype — Design

Date: 2026-11-26

## Intent

Nephos is a minimalist, personal dashboard that answers "what's worth looking up
at in my sky?" The prototype shows, for the user's location:

1. **Today's card** — sunrise/sunset times, temp high/low, precipitation, air
   quality (AQI), and tonight's sunset color score (SunsetHue).
2. **30-day moon events** — eclipses (solar and lunar, including blood moons),
   full/new moons, supermoons.
3. **Upcoming sunset/sunrise scores** — the next several days' SunsetHue
   scores, so the user can see which evening will be spectacular.

The astronomy engine (cosinekitty/astronomy) is the heart of the app: all
moon/eclipse events are computed locally from it. SunsetHue is the primary
external data source; Open-Meteo (no key) supplies weather and AQI.

## Goals

- Working end-to-end prototype: location → dashboard.
- Location via browser geolocation, with manual lat/lon input as fallback.
- **Responsive: works on desktop and mobile browsers** (no app shells yet).
- Responsive layout built from the start: single-column on mobile, multi-column
  on wide screens. No desktop-only assumptions in the structure.

## Non-goals (for now)

- Accounts, persistence, notifications.
- Planet visibility, ISS passes, meteor showers (engine support exists; UI later).
- Maps, images, animations.
- Polished styling — deliberately plain, easy to restyle later.

## Constraints

- **SunsetHue requires an API key** (free tier, ~100 req/day). Key stays
  server-side, in an environment variable. The backend caches responses per
  (date, rounded location) in-memory with a long TTL so quotas are never
  approached. The prototype must build and run **without** a key set —
  sunset scores render as unavailable, everything else works.
- **Open-Meteo** (forecast + air quality) needs no key; free non-commercial use.
- Node 22, TypeScript throughout, pnpm workspaces.
- `astronomy` library is JS/TS-native; runs identically in Node (API side) —
  all engine computation happens server-side.

## Decisions made

- **Stack**: pnpm monorepo, TypeScript, Fastify (API), React + Vite (web).
  Chosen over static client-only (SunsetHue key exposure + caching needs a
  server) and Python backend (engine is JS-native; no need to cross languages).
- **Structure**:
  - `packages/engine` — pure TS functions wrapping `astronomy`:
    `getMoonEvents(lat, lon, from, to)` returning eclipses (with visibility
    for the location), full/new moons, supermoons. Event model shared by API
    and web. Unit-tested with the `astronomy` library's own expected values.
    - **Supermoon threshold** (builder's call, to finalize in planning):
      full moon whose range distance is in the shortest ~10% of full-moon
      distances observed across a ±1 year window (~35 full moons).
  - `apps/api` — Fastify server:
    - `GET /sky?lat&lon` — today's card (Open-Meteo daily forecast + current
      AQI + SunsetHue sunset/sunrise prediction for today).
    - `GET /events?lat&lon&days=30` — moon events from the engine +
      SunsetHue scores for the next N days.
    - `lib/providers/` — one module per external API (openmeteo, sunsethue),
      each with an in-memory TTL cache. `sunsethue.ts` reads
      `SUNSETHUE_API_KEY` from env; if absent, returns `null` scores and the
      API degrades gracefully.
  - `apps/web` — React + Vite:
    - Location gate: request `navigator.geolocation`, fall back to a manual
      lat/lon form (also reachable for users who deny permission).
    - Dashboard: three sections as above.
    - Styling: one plain CSS file, CSS grid/flex, mobile-first (single column
      → multi-column via media queries). Easy to restyle.
    - Vite dev proxy `/api` → Fastify, so no CORS or key handling in the
      browser.
- **Time handling**: engine works in UTC/Julian dates internally; API returns
  ISO 8601 UTC; web formats in the user's local timezone (and Open-Meteo
  returns local times with the timezone name, which the web displays as-is).

## SunsetHue key — where to add it later

- Server env: `SUNSETHUE_API_KEY=<key>` in `apps/api/.env`
  (Vite-style `dotenv` loading, or the shell). The webapp never sees the key.
- Sign up free at sunsethue.com; key is passed to their API as `&key=...`.
- Without the key: dashboard runs fully except sunset scores show
  "score unavailable".
- **SunsetHue quota math** (builder's call): `GET /events?days=N` fetches
  N per-day SunsetHue calls on the first request for a location, then serves
  everything from cache. Cache TTL: today and past dates 24 h, future dates
  6 h (predictions stabilize as the date approaches). A few active
  locations stay far under the ~100 req/day free quota.

## Open to the builder

- Exact supermoon percentile/threshold (verify against known supermoon dates).
- Error UI for geolocation denial and provider failures (keep minimal).
- Test strategy: engine unit tests are mandatory; API/web are prototype-grade
  (no test harness needed for web).
