import { Router, type IRouter } from "express";
import { db, opportunitiesTable, sourceStatusTable } from "@workspace/db";
import {
  GetSummaryResponse,
  ListOpportunitiesResponse,
  ListSourcesResponse,
  RefreshSourcesResponse,
} from "@workspace/api-zod";
import { PORTAL_SOURCES, refresh, SOURCES } from "../lib/housing";
import { combineOptions, STAGE_ORDER } from "../lib/housing/buildings";
import { dedupe, propertyKeys, sameCity } from "../lib/housing/dedupe";
import { COUNTIES, pacificDate, type Listing } from "../lib/housing/types";

const router: IRouter = Router();

/** A portal entry for one unit size must not borrow the rent of another size. */
function coversUnitSize(name: string, rent: string): boolean {
  if (/\bstudios?\b/i.test(name)) return /studio/i.test(rent);
  const bedrooms = /(\d)[\s-]*(bed|br\b)/i.exec(name)?.[1];
  return !bedrooms || new RegExp(`\\b${bedrooms}\\s?BR`, "i").test(rent);
}

async function load() {
  const rows = await db.select().from(opportunitiesTable);
  const today = pacificDate(new Date());
  // One entry per property: live portals first, then state filings, then the monthly
  // list, then HUD's directory, then approval records, which are the oldest news.
  // A closed portal listing comes last, so it cannot hide one still worth calling.
  const ranks: Record<string, number> = { state: 0.5, openhouse: 1, sfseniors: 1, hud: 2, approvals: 3 };
  const rank = (row: (typeof rows)[number]) => {
    const { stage, applicationDeadline } = row.data as unknown as Listing;
    const closed = stage === "waitlist_closed" || (applicationDeadline !== null && applicationDeadline < today);
    return PORTAL_SOURCES.has(row.sourceId) && closed ? 4 : ranks[row.sourceId] ?? 0;
  };
  const { shown, lenders } = dedupe(rows, rank);
  // A monthly-list entry that gives way to another source still lends it its rent.
  const monthly = lenders.filter((r) => ranks[r.sourceId] === ranks.openhouse && r.data.rent);
  const entries = shown.map((r) => {
    const { trustedUntil, ...data } = r.data as unknown as Omit<Listing, "id">;
    // A date can pass between source checks, or while a source is failing.
    let stage = data.stage;
    if (stage === "open" && data.applicationDeadline && data.applicationDeadline < today) stage = "waitlist_closed";
    else if (stage === "open" && trustedUntil && trustedUntil < today) stage = "ask";
    return {
      ...data, stage, id: r.id, sourceId: r.sourceId,
      firstSeenAt: r.firstSeenAt, updatedAt: r.updatedAt, stageChangedAt: r.stageChangedAt,
    };
  });
  return combineOptions(entries, (entry) => {
    const keys = propertyKeys({ ...entry });
    const lender = monthly.find((r) => sameCity(r.data.city, entry.city) && propertyKeys(r.data).some((k) => keys.includes(k)));
    const rent = lender && `${lender.data.rent} (from ${lender.data.sourceName})`;
    return rent && coversUnitSize(entry.name, rent) ? rent : null;
  });
}

let loading: ReturnType<typeof load> | null = null;

/** The page asks for the list and the summary together; they share one read. */
function listings() {
  loading ??= load().finally(() => { loading = null; });
  return loading;
}

// Responses are validated by shape, then sent as-is so dates stay plain strings.
router.get("/opportunities", async (_req, res) => {
  // A card with several options sorts by its soonest open one, listed first.
  const due = (o: Awaited<ReturnType<typeof listings>>[number]) =>
    ("options" in o ? o.options[0]!.applicationDeadline : o.applicationDeadline) ?? "9999";
  const all = [...(await listings())].sort(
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
