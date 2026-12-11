import { useEffect, useState } from "react";
import { fetchGeocode, type GeoLocation, type GeocodeResult } from "../api";

interface Props {
  onLocation: (loc: GeoLocation & { name?: string }) => void;
}

type SearchState =
  | { kind: "idle" }
  | { kind: "searching" }
  | { kind: "results"; results: GeocodeResult[] }
  | { kind: "error"; message: string };

function label(r: GeocodeResult): string {
  return [r.name, r.admin1, r.country].filter(Boolean).join(", ");
}

export function LocationGate({ onLocation }: Props) {
  const [status, setStatus] = useState<"asking" | "search">("asking");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<SearchState>({ kind: "idle" });

  useEffect(() => {
    if (!("geolocation" in navigator)) {
      setStatus("search");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        onLocation({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      () => setStatus("search"),
      { timeout: 8000 },
    );
  }, [onLocation]);

  async function doSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setSearch({ kind: "searching" });
    try {
      const { results } = await fetchGeocode(q);
      setSearch({ kind: "results", results });
    } catch (err) {
      setSearch({
        kind: "error",
        message: err instanceof Error ? err.message : "search failed",
      });
    }
  }

  return (
    <div className="card gate">
      <h1>nephos</h1>
      <p className="tagline">what's worth looking up at</p>

      {status === "asking" ? (
        <p className="muted">Asking your device for its location…</p>
      ) : (
        <div>
          <p className="muted">Location unavailable - search for your place:</p>
          <form className="search-form" onSubmit={doSearch}>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. Toronto, Warsaw, Kobe"
              aria-label="Place name"
              autoFocus
            />
            <button type="submit" disabled={search.kind === "searching"}>
              Search
            </button>
          </form>

          {search.kind === "searching" && <p className="muted">Searching…</p>}

          {search.kind === "error" && <p className="error">{search.message}</p>}

          {search.kind === "results" &&
            (search.results.length === 0 ? (
              <p className="muted">
                No place found - try a bigger or more specific name.
              </p>
            ) : (
              <ul className="search-list">
                {search.results.map((r, i) => (
                  <li key={`${r.lat},${r.lon},${i}`}>
                    <button
                      onClick={() =>
                        onLocation({ lat: r.lat, lon: r.lon, name: r.name })
                      }
                    >
                      {label(r)}
                    </button>
                  </li>
                ))}
              </ul>
            ))}
        </div>
      )}
    </div>
  );
}
