import { useEffect, useState } from 'react';
import type { GeoLocation } from '../api';

interface Props {
  onLocation: (loc: GeoLocation) => void;
  /** rendered by App when a location is already set */
  onRequestChange?: () => void;
}

export function LocationGate({ onLocation }: Props) {
  const [status, setStatus] = useState<'asking' | 'manual'>('asking');
  const [lat, setLat] = useState('');
  const [lon, setLon] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setStatus('manual');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      pos => onLocation({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      () => setStatus('manual'),
      { timeout: 8000 },
    );
  }, [onLocation]);

  function submit() {
    const la = Number(lat);
    const lo = Number(lon);
    if (!Number.isFinite(la) || la < -90 || la > 90) {
      setError('Latitude must be a number between -90 and 90.');
      return;
    }
    if (!Number.isFinite(lo) || lo < -180 || lo > 180) {
      setError('Longitude must be a number between -180 and 180.');
      return;
    }
    setError(null);
    onLocation({ lat: la, lon: lo });
  }

  return (
    <div className="card gate">
      <h1>Nephos</h1>
      <p className="tagline">what's worth looking up at</p>

      {status === 'asking' ? (
        <p className="muted">Asking your device for its location…</p>
      ) : (
        <form
          className="manual-form"
          onSubmit={e => {
            e.preventDefault();
            submit();
          }}
        >
          <p className="muted">
            Location is unavailable (or you denied it) — enter it manually:
          </p>
          <div className="row">
            <label>
              Latitude
              <input
                type="number"
                step="any"
                min="-90"
                max="90"
                value={lat}
                onChange={e => setLat(e.target.value)}
                placeholder="52.23"
              />
            </label>
            <label>
              Longitude
              <input
                type="number"
                step="any"
                min="-180"
                max="180"
                value={lon}
                onChange={e => setLon(e.target.value)}
                placeholder="21.01"
              />
            </label>
            <button type="submit">Show sky</button>
          </div>
          {error && <p className="error">{error}</p>}
        </form>
      )}
    </div>
  );
}
