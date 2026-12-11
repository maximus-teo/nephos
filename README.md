# nephos

A minimalist, personal dashboard that answers **"what's worth looking up at
in my sky?"** for your location.

- **Today's card** - sunrise/sunset times, temp high/low, precipitation,
  air quality (US AQI), and tonight's sunset color score (SunsetHue).
- **Next 30 days** - moon phases, supermoons/micromoons, blue & harvest moons,
  perigees/apogees, equinoxes & solstices, meteor shower peaks, and solar/lunar
  eclipses, computed by the open-source [`astronomy-engine`](https://github.com/cosinekitty/astronomy)
  library (no API needed).
- **Moon in daylight** - the windows each day when both the Sun and the Moon
  are up for your location (Moon >= 5° high and out of the Sun's glare).
- **Next 3 days** - sunrise/sunset color scores, so you can see which evening will be
  spectacular.

## Stack

pnpm monorepo, TypeScript everywhere, Node 22.

| Path              | What                                                                                   |
| ----------------- | -------------------------------------------------------------------------------------- |
| `packages/engine` | Pure TS astronomy engine (phases, eclipses, supermoons, seasons, meteors), unit-tested |
| `apps/api`        | Fastify server - `/sky` and `/events`, caches external APIs                            |
| `apps/web`        | React + Vite SPA - geolocation gate + dashboard, responsive (mobile & desktop)         |

## Run it

```bash
corepack enable
pnpm install
pnpm --filter @nephos/engine build

# terminal 1 - API on :3001
pnpm --filter @nephos/api dev

# terminal 2 - web on :5173 (proxies /api → :3001)
pnpm --filter @nephos/web dev
```

Open <http://localhost:5173>. Grant geolocation (or enter coordinates
manually).

## SunsetHue API key

SunsetHue requires a (free) API key. **Without it, the app works fully -
sunset scores just show as "score unavailable".**

To enable scores:

1. Get a free key at <https://sunsethue.com>.
2. Copy `apps/api/.env.example` to `apps/api/.env` and set:

   ```
   SUNSETHUE_API_KEY=your-key-here
   ```

3. Restart the API (`pnpm --filter @nephos/api dev`).

The key lives **only on the server**; the browser never sees it. The API
caches responses per (date, rounded location) - 6 h for today/future dates,
24 h for past - so the free-tier daily quota is never approached.

## Data sources

- [`astronomy-engine`](https://www.npmjs.com/package/astronomy-engine) -
  moon phases, eclipses, distances (offline, no key).
- [Open-Meteo](https://open-meteo.com) - daily forecast + air quality (no key).
- [SunsetHue](https://sunsethue.com) - sunset/sunrise color predictions (free key).

## Tests

```bash
pnpm -r test   # engine + api (vitest)
pnpm -r build  # typecheck + build all packages
```
