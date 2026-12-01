# Nephos — Location-by-Name Search — Design

Date: 2026-11-26 (addendum to the prototype design)

## Intent

Users should be able to find their location by typing a place name
("toronto", "warsaw", "kobe") instead of entering raw latitude/longitude.
Open-Meteo provides a free, keyless geocoding API for this.

## Scope

- **New API route** `GET /geocode?q=<name>` — proxies
  `https://geocoding-api.open-meteo.com/v1/search?name=<q>&count=5&language=en`
  and returns the top 5 matches as
  `{ name, admin1, country, lat, lon }`.
  - 400 when `q` is missing/empty after trim.
  - Response: `{ results: [...] }`; empty `results` array when nothing
    matches (still 200).
  - 502 JSON when the geocoding API fails.
  - Results cached per query (lowercased, trimmed) with a 30-day TTL using
    the existing `makeCache` — place coordinates don't move.
- **Web** — `LocationGate`'s manual lat/lon form is replaced by a search
  box: type a name → up to 5 clickable matches → selecting one loads the
  dashboard. Empty results → "No place found — try a bigger or more
  specific name."
- Browser geolocation remains the first attempt; the search box is the
  fallback (and is reachable via "change location").
- The raw lat/lon form is removed (per partner: "instead of").

## Non-goals

- Fuzzy/autocomplete-as-you-type (simple submit-then-list is enough for a
  prototype).
- Saving recent locations.
- Coordinate escape hatch (geocoder covers it well; can be added later).

## Decisions

- Geocoding runs server-side (consistent with all other provider calls;
  keeps the web app's one job — calling our own API).
- Display label for a match: `Name, Admin1, Country` with empty parts
  omitted (e.g. "Toronto, Ontario, Canada"; "Warsaw, Poland").
