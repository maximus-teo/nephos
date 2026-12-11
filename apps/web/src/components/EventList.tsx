import type { MoonEventOut } from "../api";
import { solarSeasonLabel, harvestMoonLabel } from "@nephos/engine";
import { formatInZone, zoneAbbreviation } from "../time";

const LABELS: Record<string, string> = {
  "full-moon": "Full moon",
  "new-moon": "New moon",
  "first-quarter": "First quarter",
  "last-quarter": "Last quarter",
  perigee: "Perigee (Moon closest to Earth)",
  apogee: "Apogee (Moon farthest from Earth)",
  "meteor-shower": "Meteor shower peak",
  "solar-total": "Total solar eclipse",
  "solar-annular": "Annular solar eclipse",
  "solar-partial": "Partial solar eclipse",
  "lunar-total": "Total lunar eclipse (blood moon)",
  "lunar-partial": "Partial lunar eclipse",
  "lunar-penumbral": "Penumbral lunar eclipse",
};

function label(e: MoonEventOut, lat: number): string {
  if (e.supermoon) return "Supermoon (full moon)";
  if (e.micromoon) return "Micromoon (full moon)";
  if (e.type === "full-moon") {
    if (e.harvestMoon) return harvestMoonLabel(lat);
    if (e.blueMoon) return "Blue moon (full moon)";
  }
  if (e.type === "meteor-shower") return `${e.name} meteor shower (peak)`;
  if (
    e.type === "vernal-equinox" ||
    e.type === "summer-solstice" ||
    e.type === "autumnal-equinox" ||
    e.type === "winter-solstice"
  ) {
    return solarSeasonLabel(e.type, lat);
  }
  return LABELS[e.type] ?? e.type;
}

function localDateTime(
  iso: string,
  timeZone: string | null,
  dateOnly = false,
): string {
  return formatInZone(iso, timeZone, dateOnly);
}

export function EventList({
  events,
  timezone,
  lat,
}: {
  events: MoonEventOut[];
  timezone: string | null;
  lat: number;
}) {
  return (
    <section className="card wide">
      <h2>Next 30 days - moon, sun &amp; sky events</h2>
      <p className="muted">
        {timezone === null
          ? "Timezone unavailable, showing UTC"
          : `In local time (${zoneAbbreviation(timezone)})`}
      </p>
      {events.length === 0 ? (
        <p className="muted">No notable events in the next 30 days.</p>
      ) : (
        <ul className="events">
          {events.map((e) => (
            <li
              key={e.at}
              className={e.visible === false ? "dimmed" : undefined}
            >
              <span className="event-label">{label(e, lat)}</span>
              <span className="event-when">
                {localDateTime(e.at, timezone, e.type === "meteor-shower")}
              </span>
              {typeof e.distanceKm === "number" && (
                <span className="muted event-dist">
                  {Math.round(e.distanceKm).toLocaleString()} km
                </span>
              )}
              {e.visible === false && (
                <span className="muted"> (not visible here)</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
