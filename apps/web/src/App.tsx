import { useCallback, useState } from 'react';
import type { GeoLocation } from './api';
import { LocationGate } from './components/LocationGate';
import { Dashboard } from './components/Dashboard';

export default function App() {
  const [loc, setLoc] = useState<GeoLocation | null>(null);

  const handleLocation = useCallback((next: GeoLocation) => setLoc(next), []);

  if (!loc) return <LocationGate onLocation={handleLocation} />;

  return (
    <div className="wrap">
      <header className="header">
        <h1>Nephos</h1>
        <button className="linklike" onClick={() => setLoc(null)}>
          change location
        </button>
      </header>
      <Dashboard lat={loc.lat} lon={loc.lon} />
    </div>
  );
}
