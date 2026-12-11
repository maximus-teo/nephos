import { useCallback, useState } from "react";
import type { GeoLocation } from "./api";
import { LocationGate } from "./components/LocationGate";
import { Dashboard } from "./components/Dashboard";

interface SelectedLocation extends GeoLocation {
  /** Display name of the chosen place (when it came from a search) */
  name?: string;
}

export default function App() {
  const [loc, setLoc] = useState<SelectedLocation | null>(null);

  const handleLocation = useCallback(
    (next: SelectedLocation) => setLoc(next),
    [],
  );

  if (!loc) return <LocationGate onLocation={handleLocation} />;

  return (
    <div className="wrap">
      <header className="header">
        <div className="header-title">
          <h1>nephos</h1>
          {loc.name && <span className="header-city">{loc.name}</span>}
        </div>
        <button className="linklike" onClick={() => setLoc(null)}>
          change location
        </button>
      </header>
      <Dashboard lat={loc.lat} lon={loc.lon} />
    </div>
  );
}
