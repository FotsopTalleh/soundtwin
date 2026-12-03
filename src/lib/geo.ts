import "server-only";
import { norm } from "./normalize";

type GeoResult = { name: string; latitude: number; longitude: number; country?: string; country_code?: string };

const RAW_COUNTRY_ALIASES: Record<string, string> = {
  usa: "us",
  "united states": "us",
  "united states of america": "us",
  america: "us",
  uk: "gb",
  "united kingdom": "gb",
  england: "gb",
  britain: "gb",
  "great britain": "gb",
  uae: "ae",
};
// Keys go through norm() too, so "United States" / "united-states" / "UnitedStates" all hit.
const COUNTRY_ALIASES: Record<string, string> = Object.fromEntries(
  Object.entries(RAW_COUNTRY_ALIASES).map(([k, v]) => [norm(k), v]),
);

/**
 * Geocode "city, country" with Open-Meteo's free geocoder (no API key).
 * Returns null on failure. Matching then falls back to comparing names.
 */
export async function geocode(city: string, country: string): Promise<{ lat: number; lon: number } | null> {
  try {
    const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
    url.searchParams.set("name", city.trim());
    url.searchParams.set("count", "10");
    url.searchParams.set("language", "en");
    url.searchParams.set("format", "json");
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { results?: GeoResult[] };
    const results = data.results ?? [];
    if (!results.length) return null;
    const c = norm(country);
    const code = COUNTRY_ALIASES[c] ?? (c.length === 2 ? c : null);
    const hit =
      results.find((r) => (code && norm(r.country_code) === code) || norm(r.country) === c) ?? results[0];
    return { lat: hit.latitude, lon: hit.longitude };
  } catch {
    return null;
  }
}

export function sameCountry(a: string, b: string): boolean {
  const na = norm(a);
  const nb = norm(b);
  return (COUNTRY_ALIASES[na] ?? na) === (COUNTRY_ALIASES[nb] ?? nb);
}

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
