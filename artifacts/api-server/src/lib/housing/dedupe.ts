/**
 * Second addresses confirmed to be the same building, checked against the
 * operator's site. Add one only after confirming it: nearby names can be
 * separate buildings (Lesley Plaza and Lesley Towers, for example).
 */
const SAME_BUILDING: Record<string, string> = {
  // Allen Temple Gardens is "Arms III"; East 14th Street is now International Blvd.
  "Alameda|10121|14th": "Alameda|10121|international",
  // Arms II is the second address of the combined "Arms I / II" listing.
  "Alameda|1388|81st": "Alameda|8135|international",
};

/** Name and street address, loosely matched, within a county. */
export function propertyKeys(data: Record<string, unknown>): string[] {
  // "Arms I / II" must not collapse into "Arms III", a different building.
  const simple = (v: unknown) => String(v ?? "").toLowerCase().replace(/\s*[/&]\s*/g, " and ")
    .replace(/\b(senior|seniors|apartments?|apts?|homes|housing)\b/g, "").replace(/[^a-z0-9]+/g, "");
  const street = /^(\d+)\s+(?:(?:north|south|east|west|n|s|e|w)\.?\s+)?([a-z0-9]+)/i.exec(String(data.address ?? ""));
  const place = street && `${data.county}|${street[1]}|${street[2]!.toLowerCase()}`;
  const name = simple(data.name);
  const city = simple(data.city);
  // "Elk Grove Old Town" in one source is "Old Town" in Elk Grove in another.
  const local = city && name.startsWith(city) ? name.slice(city.length) : "";
  return [
    `${data.county}|${name}`,
    ...(local ? [`${data.county}|${local}`] : []),
    ...(place ? [place] : []),
    ...(place && SAME_BUILDING[place] ? [SAME_BUILDING[place]] : []),
  ];
}

const simpleCity = (v: unknown) => String(v ?? "").toLowerCase().replace(/[^a-z]+/g, "");

/** Sources that leave the city out can still match. */
export const sameCity = (a: unknown, b: unknown) =>
  !simpleCity(a) || !simpleCity(b) || simpleCity(a) === simpleCity(b);

/** Hides each row that is also held, under a matching name or street, by a better source. */
export function dedupe<T extends { data: Record<string, unknown> }>(rows: T[], rank: (row: T) => number) {
  const held = new Map<string, T[]>();
  for (const row of rows) {
    for (const key of propertyKeys(row.data)) held.set(key, [...(held.get(key) ?? []), row]);
  }
  const hidden = (row: T) => propertyKeys(row.data).some((key) =>
    held.get(key)!.some((other) => rank(other) < rank(row) && sameCity(other.data.city, row.data.city)));
  const shown: T[] = [];
  const lenders: T[] = [];
  for (const row of rows) (hidden(row) ? lenders : shown).push(row);
  return { shown, lenders };
}
