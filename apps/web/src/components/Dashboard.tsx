import type { GeoLocation } from '../api';

interface Props {
  lat: number;
  lon: number;
}

export function Dashboard({ lat, lon }: Props) {
  // replaced with the real dashboard in Task 7
  return (
    <div className="card">
      <h2>Dashboard</h2>
      <p className="muted">
        Location: {lat.toFixed(4)}, {lon.toFixed(4)}
      </p>
    </div>
  );
}
