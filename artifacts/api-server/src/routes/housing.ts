import { Router, type IRouter } from "express";
import { db, opportunitiesTable, sourceStatusTable } from "@workspace/db";
import {
  GetSummaryResponse,
  ListOpportunitiesResponse,
  ListSourcesResponse,
  RefreshSourcesResponse,
} from "@workspace/api-zod";
import { refresh, SOURCES } from "../lib/housing";
import { combineOptions, STAGE_ORDER } from "../lib/housing/buildings";
import { COUNTIES, pacificDate, type Listing } from "../lib/housing/types";

const router: IRouter = Router();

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
function propertyKeys(data: Record<string, unknown>): string[] {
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

/** A portal entry for one unit size must not borrow the rent of another size. */
function coversUnitSize(name: string, rent: string): boolean {
  if (/\bstudios?\b/i.test(name)) return /studio/i.test(rent);
  const bedrooms = /(\d)[\s-]*(bed|br\b)/i.exec(name)?.[1];
  return !bedrooms || new RegExp(`\\b${bedrooms}\\s?BR`, "i").test(rent);
}

async function listings() {
  const rows = await db.select().from(opportunitiesTable);
  const today = pacificDate(new Date());
  // One entry per property: live portals and state filings first, then the monthly
  // list, then HUD's directory, then approval records, which are the oldest news.
  const ranks: Record<string, number> = { openhouse: 1, sfseniors: 1, hud: 2, approvals: 3 };
  const rank = (sourceId: string) => ranks[sourceId] ?? 0;
  const seen = new Map<string, number>();
  for (const r of rows) {
    for (const key of propertyKeys(r.data)) seen.set(key, Math.min(seen.get(key) ?? 3, rank(r.sourceId)));
  }
  const shown = rows.filter((r) => propertyKeys(r.data).every((key) => seen.get(key)! >= rank(r.sourceId)));
  // A monthly-list entry that gives way to another source still lends it its rent.
  const listRents = new Map<string, string>();
  for (const r of rows.filter((r) => rank(r.sourceId) === ranks.openhouse && !shown.includes(r))) {
    const { rent, sourceName } = r.data as unknown as Listing;
    if (rent) for (const key of propertyKeys(r.data)) listRents.set(key, `${rent} (from ${sourceName})`);
  }
  const entries = shown.map((r) => {
    const { trustedUntil, ...data } = r.data as unknown as Omit<Listing, "id">;
    // A date can pass between source checks, or while a source is failing.
    let stage = data.stage;
    if (stage === "open" && data.applicationDeadline && data.applicationDeadline < today) stage = "waitlist_closed";
    else if (stage === "open" && trustedUntil && trustedUntil < today) stage = "ask";
    return { ...data, stage, id: r.id, sourceId: r.sourceId, firstSeenAt: r.firstSeenAt, updatedAt: r.updatedAt };
  });
  return combineOptions(entries, (entry) => {
    const rent = propertyKeys({ ...entry }).map((key) => listRents.get(key)).find(Boolean);
    return rent && coversUnitSize(entry.name, rent) ? rent : null;
  });
}

// Responses are validated by shape, then sent as-is so dates stay plain strings.
router.get("/opportunities", async (_req, res) => {
  // A card with several options sorts by its soonest open one, listed first.
  const due = (o: Awaited<ReturnType<typeof listings>>[number]) =>
    ("options" in o ? o.options[0]!.applicationDeadline : o.applicationDeadline) ?? "9999";
  const all = (await listings()).sort(
    (a, b) => STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage) ||
      due(a).localeCompare(due(b)) ||
      a.name.localeCompare(b.name),
  );
  ListOpportunitiesResponse.parse(all);
  res.json(all);
});

router.get("/summary", async (_req, res) => {
  const all = await listings();
  const checks = await db.select().from(sourceStatusTable);
  const last = checks.filter((c) => c.status === "ok").map((c) => c.lastCheckedAt.getTime());
  const count = (...stages: string[]) => all.filter((o) => stages.includes(o.stage)).length;
  const summary = {
    total: all.length,
    open: count("open"),
    openingSoon: count("opening_soon"),
    early: count("planned", "funded"),
    lastCheckedAt: last.length ? new Date(Math.max(...last)).toISOString() : null,
    counties: COUNTIES.map((county) => ({
      county,
      total: all.filter((o) => o.county === county).length,
      open: all.filter((o) => o.county === county && o.stage === "open").length,
    })),
  };
  GetSummaryResponse.parse(summary);
  res.json(summary);
});

router.get("/sources", async (_req, res) => {
  const checks = new Map((await db.select().from(sourceStatusTable)).map((c) => [c.id, c]));
  const sources = SOURCES.map(({ load, ...s }) => ({
    ...s,
    automatic: Boolean(load),
    lastCheckedAt: checks.get(s.id)?.lastCheckedAt.toISOString() ?? null,
    status: load ? checks.get(s.id)?.status ?? "never" : "manual",
  }));
  ListSourcesResponse.parse(sources);
  res.json(sources);
});

router.post("/refresh", async (_req, res) => {
  res.json(RefreshSourcesResponse.parse(await refresh()));
});

export default router;
