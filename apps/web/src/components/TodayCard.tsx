import type { SkyResponse } from '../api';

function aqiLabel(aqi: number): string {
  if (aqi <= 50) return 'good';
  if (aqi <= 100) return 'moderate';
  return 'unhealthy';
}

function localTime(iso: string | null): string {
  // Open-Meteo returns local wall time without a tz suffix — display as-is.
  if (!iso) return '—';
  const m = iso.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  return m ? m[2] : iso;
}

export function TodayCard({ sky }: { sky: SkyResponse }) {
  const noWeather = !sky.weatherAvailable || sky.tempMaxC === null;
  return (
    <section className="card">
      <h2>Today</h2>
      {noWeather && (
        <p className="muted">Weather unavailable right now — retrying on reload.</p>
      )}
      <dl className="kv">
        <div>
          <dt>Sunrise</dt>
          <dd>{localTime(sky.sunrise)}</dd>
        </div>
        <div>
          <dt>Sunset</dt>
          <dd>{localTime(sky.sunset)}</dd>
        </div>
        <div>
          <dt>Temperature</dt>
          <dd>
            {sky.tempMinC === null || sky.tempMaxC === null
              ? '—'
              : `${sky.tempMinC}°C / ${sky.tempMaxC}°C`}
          </dd>
        </div>
        <div>
          <dt>Precipitation</dt>
          <dd>{sky.precipMm === null ? '—' : `${sky.precipMm} mm`}</dd>
        </div>
        <div>
          <dt>Air quality</dt>
          <dd>{sky.aqi === null ? '—' : `${sky.aqi} (${aqiLabel(sky.aqi)})`}</dd>
        </div>
        <div>
          <dt>Sunset score</dt>
          <dd>
            {sky.sunsetScore === null ? (
              <>
                score unavailable
                {sky.scoreSource !== 'sunsethue' && (
                  <span className="muted">
                    {' — '}add your SunsetHue key in <code>apps/api/.env</code>
                  </span>
                )}
              </>
            ) : (
              <>
                <span className="score">{sky.sunsetScore}</span>
                <span className="muted">
                  {' '}
                  {sky.scoreSource === 'sunsethue' ? 'SunsetHue' : 'local model'}
                </span>
              </>
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
}
