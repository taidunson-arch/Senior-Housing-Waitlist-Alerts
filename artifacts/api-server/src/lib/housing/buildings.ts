import type { Listing, Stage } from "./types";

export type Entry = Listing & { sourceId: string; firstSeenAt: Date; updatedAt: Date; stageChangedAt: Date | null };

export interface BuildingOption {
  id: string;
  label: string;
  stage: Stage;
  units: number | null;
  applicationDeadline: string | null;
  incomeNote: string | null;
  rent: string | null;
  applyUrl: string | null;
  sourceUrl: string;
}

/** Only live portals list one building several times, once per unit size. */
const PORTALS = new Set(["doorway", "sanjose", "sf"]);

export const STAGE_ORDER: Stage[] = ["open", "opening_soon", "ask", "funded", "planned", "waitlist_closed"];

/** The building's name without the unit size a portal adds to it. */
const baseName = (name: string) => name.toLowerCase()
  .replace(/\b(studios?|\d[\s-]*(bed(room)?s?|br)|apartments?)\b/g, "")
  .replace(/[^a-z0-9]+/g, "");

const shared = <T>(values: T[]): T | null => (values.every((v) => v === values[0]) ? values[0]! : null);

/**
 * One entry per building. `listRent` is rent borrowed from the monthly list,
 * which describes the building rather than any one option.
 */
export function combineOptions(entries: Entry[], listRent: (entry: Entry) => string | null) {
  const buildings = new Map<string, Entry[]>();
  for (const entry of entries) {
    const address = entry.address?.toLowerCase().replace(/[^a-z0-9]+/g, "");
    const key = PORTALS.has(entry.sourceId) && address
      ? `${entry.sourceId}|${entry.county}|${address}|${baseName(entry.name)}`
      : entry.id;
    buildings.set(key, [...(buildings.get(key) ?? []), entry]);
  }
  return [...buildings.values()].map((members) => {
    // The shortest name is the building's own; it stays the card's identity.
    members.sort((a, b) => a.name.length - b.name.length || a.id.localeCompare(b.id));
    const { sourceId: _sourceId, ...main } = members[0]!;
    const borrowed = members.map(listRent).find(Boolean) ?? null;
    if (members.length === 1) return { ...main, rent: main.rent ?? borrowed };

    members.sort((a, b) =>
      STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage) ||
      (a.applicationDeadline ?? "9999").localeCompare(b.applicationDeadline ?? "9999"));
    const all = <K extends keyof Entry>(field: K) => shared(members.map((m) => m[field]));
    const ownRents = members.map((m) => m.rent ?? null);
    const options: BuildingOption[] = members.map((m) => ({
      id: m.id,
      label: m.name,
      stage: m.stage,
      units: m.units,
      applicationDeadline: m.applicationDeadline,
      incomeNote: m.incomeNote,
      rent: m.rent ?? null,
      applyUrl: m.applyUrl,
      sourceUrl: m.sourceUrl,
    }));
    return {
      ...main,
      stage: members[0]!.stage,
      units: members.every((m) => m.units !== null) ? members.reduce((n, m) => n + m.units!, 0) : null,
      minAge: all("minAge"),
      timing: all("timing"),
      applicationDeadline: all("applicationDeadline"),
      incomeNote: all("incomeNote"),
      rent: ownRents.some(Boolean) ? shared(ownRents) : borrowed,
      notes: [...new Set(members.map((m) => m.notes).filter(Boolean))].join(" ") || null,
      applyUrl: null,
      // A newly added option marks the whole card as new.
      firstSeenAt: new Date(Math.max(...members.map((m) => m.firstSeenAt.getTime()))),
      updatedAt: new Date(Math.max(...members.map((m) => m.updatedAt.getTime()))),
      stageChangedAt: members.reduce<Date | null>(
        (latest, m) => (m.stageChangedAt && (!latest || m.stageChangedAt > latest) ? m.stageChangedAt : latest), null),
      options,
    };
  });
}
