import type { MoonEventOut } from "../api";

const LABELS: Record<string, string> = {
  "full-moon": "Full moon",
  "new-moon": "New moon",
  "solar-total": "Total solar eclipse",
  "solar-annular": "Annular solar eclipse",
  "solar-partial": "Partial solar eclipse",
  "lunar-total": "Total lunar eclipse (blood moon)",
  "lunar-partial": "Partial lunar eclipse",
  "lunar-penumbral": "Penumbral lunar eclipse",
};

function label(e: MoonEventOut): string {
  if (e.supermoon) return "Supermoon (full moon)";
  return LABELS[e.type] ?? e.type;
}

function localDateTime(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function EventList({ events }: { events: MoonEventOut[] }) {
  return (
    <section className="card wide">
      <h2>Next 30 days - moon &amp; eclipses</h2>
      {events.length === 0 ? (
        <p className="muted">No notable moon events in the next 30 days.</p>
      ) : (
        <ul className="events">
          {events.map((e) => (
            <li
              key={e.at}
              className={e.visible === false ? "dimmed" : undefined}
            >
              <span className="event-label">{label(e)}</span>
              <span className="event-when">{localDateTime(e.at)}</span>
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
