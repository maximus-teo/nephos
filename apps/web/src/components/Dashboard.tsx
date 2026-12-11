import { useCallback, useEffect, useState } from 'react';
import {
  fetchEvents,
  fetchSky,
  type EventsResponse,
  type SkyResponse,
} from '../api';
import { TodayCard } from './TodayCard';
import { EventList } from './EventList';
import { SunsetStrip } from './SunsetStrip';

interface Props {
  lat: number;
  lon: number;
}

type LoadState =
  | { kind: 'loading' }
  | { kind: 'error'; skyError: string | null; eventsError: string | null }
  | { kind: 'ready'; sky: SkyResponse | null; events: EventsResponse | null };

export function Dashboard({ lat, lon }: Props) {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [tick, setTick] = useState(0);

  const retry = useCallback(() => setTick(t => t + 1), []);

  useEffect(() => {
    let cancelled = false;
    setState({ kind: 'loading' });
    Promise.allSettled([fetchSky(lat, lon), fetchEvents(lat, lon, 30)]).then(
      ([skyRes, eventsRes]) => {
        if (cancelled) return;
        const sky = skyRes.status === 'fulfilled' ? skyRes.value : null;
        const events = eventsRes.status === 'fulfilled' ? eventsRes.value : null;
        if (sky === null && events === null) {
          setState({
            kind: 'error',
            skyError: skyRes.status === 'rejected' ? skyRes.reason?.message ?? 'failed' : null,
            eventsError:
              eventsRes.status === 'rejected' ? eventsRes.reason?.message ?? 'failed' : null,
          });
          return;
        }
        setState({ kind: 'ready', sky, events });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [lat, lon, tick]);

  if (state.kind === 'loading') {
    return <p className="muted">Loading sky…</p>;
  }

  if (state.kind === 'error') {
    return (
      <div className="card">
        <p>Could not load the sky.</p>
        <p className="muted">
          {state.skyError ?? ''} {state.eventsError ?? ''}
        </p>
        <button onClick={retry}>Retry</button>
      </div>
    );
  }

  return (
    <div className="grid">
      {state.sky ? (
        <TodayCard sky={state.sky} />
      ) : (
        <section className="card">
          <h2>Today</h2>
          <p className="muted">Weather unavailable right now.</p>
          <button onClick={retry}>Retry</button>
        </section>
      )}

      {state.events ? (
        <>
          <SunsetStrip
            sunset={state.events.sunset}
            daylightMoon={state.events.daylightMoon}
            timezone={state.events.timezone}
          />
          <EventList events={state.events.events} timezone={state.events.timezone} lat={lat} />
        </>
      ) : (
        <section className="card wide">
          <h2>Moon &amp; eclipses</h2>
          <p className="muted">Events unavailable right now.</p>
          <button onClick={retry}>Retry</button>
        </section>
      )}
    </div>
  );
}
