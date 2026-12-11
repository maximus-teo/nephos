import type { DaylightMoonOut, SunsetScoreOut } from "../api";
import { timeInZone } from "../time";

function weekday(iso: string): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    day: "numeric",
  }).format(new Date(`${iso}T12:00:00Z`));
}

/**
 * Brightness label for a daylight-moon window, from the illuminated fraction.
 * Thresholds: a crescent under 40% is dim in a bright sky (hard to spot),
 * 40-75% (quarter to gibbous) is a clearly visible "moderate" daytime moon,
 * and 75%+ (nearly full) is bright enough to cast soft shadows.
 */
function luminosity(fraction: number): { label: string; pct: number } {
  const pct = Math.round(fraction * 100);
  const label = pct < 40 ? "dim" : pct <= 75 ? "moderate" : "bright";
  return { label, pct };
}

/**
 * Next-3-days sunrise/sunset color scores, with the daylight-moon window(s)
 * for each day (both Sun and Moon up, Moon out of the Sun's glare).
 */
export function SunsetStrip({
  sunset,
  daylightMoon,
  timezone,
}: {
  sunset: SunsetScoreOut[];
  daylightMoon: DaylightMoonOut[];
  timezone: string | null;
}) {
  const days = sunset.slice(0, 3);
  return (
    <section className="card">
      <h2>Next 3 days - colors &amp; daytime moon</h2>
      <div className="strip">
        {days.map((d) => {
          const windows = daylightMoon.filter((w) => w.date === d.date);
          return (
            <div key={d.date} className="strip-cell">
              <span className="muted">{weekday(d.date)}</span>
              <span className="score" title="sunrise score">
                ↑ {d.sunriseScore === null ? "–" : d.sunriseScore}
              </span>
              <span className="score" title="sunset score">
                ↓ {d.sunsetScore === null ? "–" : d.sunsetScore}
              </span>
              {windows.length === 0 ? (
                <span className="muted strip-moon" title="No daytime-moon window">
                  ☾ –
                </span>
              ) : (
                windows.map((w) => {
                  const { label, pct } = luminosity(w.illumFraction);
                  return (
                    <span
                      key={w.from}
                      className="strip-moon"
                      title={`Moon ${Math.round(w.moonAltDeg)}° high, ${Math.round(w.sunDistanceDeg)}° from the Sun`}
                    >
                      ☾ {timeInZone(w.from, timezone)}–{timeInZone(w.to, timezone)}{" "}
                      <span className="muted">
                        {pct}% {label}
                      </span>
                    </span>
                  );
                })
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
