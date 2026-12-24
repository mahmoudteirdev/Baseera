/** Every country and its cities. Kept apart from `cities.ts`, which every page with prayer times loads. */
import { CITY_ROWS, COUNTRY_ROWS, TZS } from '@/data/world';

import { CITIES, type City } from './cities';

export interface Country {
  cc: string;
  name: string;
  en: string;
}

/** All countries (Arabic names, sorted), from the generated world data. */
export const COUNTRIES: Country[] = COUNTRY_ROWS.map(([cc, name, en]) => ({ cc, name, en }));

const countryName = new Map(COUNTRIES.map((c) => [c.cc, c.name]));

/** Rough distance in km (enough to drop a GeoNames city that duplicates a listed one). */
function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const x = ((b.lon - a.lon) * Math.PI) / 180 * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  const y = ((b.lat - a.lat) * Math.PI) / 180;
  return Math.sqrt(x * x + y * y) * 6371;
}

/**
 * Cities to offer in a country: the hand-checked Arabic-named cities first, then the capital and
 * largest cities from GeoNames (Latin names), without near-duplicates.
 */
export function citiesIn(cc: string): City[] {
  const country = countryName.get(cc) ?? cc;
  const world = CITY_ROWS.filter((r) => r[0] === cc).map(([, name, lat, lon, tz, cap], i): City => ({ id: `w-${cc}-${i}`, name, country, cc, tz: TZS[tz], lat, lon, capital: cap === 1 }));
  // A listed city takes the capital mark of the GeoNames entry it replaces.
  const curated = CITIES.filter((c) => c.cc === cc).map((c) => (world.some((w) => w.capital && km(c, w) < 15) ? { ...c, capital: true } : c));
  return [...curated, ...world.filter((w) => !curated.some((c) => km(c, w) < 15))];
}
