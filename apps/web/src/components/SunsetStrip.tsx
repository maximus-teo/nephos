import type { ScoreSource, SunsetScoreOut } from '../api';

function sourceLabel(source: ScoreSource): string {
  return source === 'sunsethue' ? 'SunsetHue' : 'local model';
}

function weekday(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric' }).format(
    new Date(`${iso}T12:00:00Z`),
  );
}

export function SunsetStrip({ sunset, scoreSource }: { sunset: SunsetScoreOut[]; scoreSource: ScoreSource }) {
  const days = sunset.slice(0, 7);
  return (
    <section className="card">
      <h2>Next 7 days — sunset colors ({sourceLabel(scoreSource)})</h2>
      <div className="strip">
        {days.map(d => (
          <div key={d.date} className="strip-cell">
            <span className="muted">{weekday(d.date)}</span>
            <span className="score">{d.sunsetScore === null ? '–' : d.sunsetScore}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
