import type { SunsetScoreOut } from "../api";

function weekday(iso: string): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    day: "numeric",
  }).format(new Date(`${iso}T12:00:00Z`));
}

export function SunsetStrip({ sunset }: { sunset: SunsetScoreOut[] }) {
  const days = sunset.slice(0, 3);
  return (
    <section className="card">
      <h2>Next 3 days - sunrise &amp; sunset colors</h2>
      <div className="strip">
        {days.map((d) => (
          <div key={d.date} className="strip-cell">
            <span className="muted">{weekday(d.date)}</span>
            <span className="score" title="sunrise score">
              ↑ {d.sunriseScore === null ? "–" : d.sunriseScore}
            </span>
            <span className="score" title="sunset score">
              ↓ {d.sunsetScore === null ? "–" : d.sunsetScore}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
