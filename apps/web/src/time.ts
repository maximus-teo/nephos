/**
 * Shared time formatting. All event/sky timestamps in the API are UTC ISO
 * strings; the UI renders them in the *chosen city's* IANA zone (DST-aware)
 * rather than the viewer's local zone.
 */

/** Short abbreviation for an IANA zone (e.g. "CEST"), or the zone itself. */
export function zoneAbbreviation(timeZone: string | null): string {
  if (!timeZone) return "UTC";
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "short",
    }).formatToParts(new Date());
    return parts.find((p) => p.type === "timeZoneName")?.value ?? timeZone;
  } catch {
    return timeZone;
  }
}

/**
 * Formats an ISO instant in the given IANA zone (falls back to UTC when the
 * zone is null or unknown).
 */
export function formatInZone(
  iso: string,
  timeZone: string | null,
  dateOnly = false,
): string {
  const options: Intl.DateTimeFormatOptions = dateOnly
    ? { month: "short", day: "numeric" }
    : {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      };
  const tz = timeZone ?? "UTC";
  try {
    return new Intl.DateTimeFormat(undefined, { ...options, timeZone: tz }).format(
      new Date(iso),
    );
  } catch {
    return new Intl.DateTimeFormat(undefined, { ...options, timeZone: "UTC" }).format(
      new Date(iso),
    );
  }
}

/** "HH:MM" wall-clock time of an ISO instant in the given IANA zone (UTC fallback). */
export function timeInZone(iso: string, timeZone: string | null): string {
  const tz = timeZone ?? "UTC";
  const fmt = (zone: string) =>
    new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", timeZone: zone }).format(
      new Date(iso),
    );
  try {
    return fmt(tz);
  } catch {
    return fmt("UTC");
  }
}
