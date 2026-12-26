import { db, opportunitiesTable, sourceStatusTable } from "@workspace/db";
import { and, eq, inArray, notInArray } from "drizzle-orm";
import { logger } from "../logger";
import { fetchBloom, fetchSanFrancisco } from "./portals";
import { fetchStateFinancing } from "./state-financing";
import { fetchSeniorList, LIST_PAGE } from "./senior-list";
import { fetchHud, HUD_PAGE } from "./hud";
import { fetchApprovals, APPROVALS_PAGE } from "./approvals";
import type { Listing } from "./types";

interface Source {
  id: string;
  name: string;
  url: string;
  coverage: string;
  load?: () => Promise<Listing[]>;
}

export const SOURCES: Source[] = [
  { id: "doorway", name: "Doorway Bay Area Housing Portal", url: "https://housingbayarea.mtc.ca.gov/listings", coverage: "Open listings across the Bay Area", load: () => fetchBloom("https://housingbayarea.mtc.ca.gov", "Doorway Bay Area Housing Portal") },
  { id: "sanjose", name: "San José Housing Portal", url: "https://housing.sanjoseca.gov/listings", coverage: "Open listings in San José and nearby", load: () => fetchBloom("https://housing.sanjoseca.gov", "San José Housing Portal") },
  { id: "sf", name: "San Francisco DAHLIA portal", url: "https://housing.sfgov.org/listings/for-rent", coverage: "City-program rentals in San Francisco", load: fetchSanFrancisco },
  { id: "state", name: "California tax credit application lists", url: "https://www.treasurer.ca.gov/ctcac/applications", coverage: "Early notice of new senior buildings in all eleven counties", load: fetchStateFinancing },
  { id: "approvals", name: "City and county approval records", url: APPROVALS_PAGE, coverage: "Early notice from city and county approvals and building permits in Sacramento and Yolo. Reported to the state once a year, so it can lag by a year or more", load: fetchApprovals },
  { id: "openhouse", name: "Openhouse senior housing list", url: LIST_PAGE, coverage: "Senior-only properties from the latest monthly All County list", load: () => fetchSeniorList() },
  { id: "hud", name: "HUD senior property map", url: HUD_PAGE, coverage: "Existing HUD-assisted buildings for older adults in all eleven counties", load: fetchHud },
  { id: "shra", name: "Sacramento Housing and Redevelopment Agency", url: "https://www.shra.org", coverage: "Sacramento City and County waitlists" },
  { id: "yolo", name: "Yolo County Housing", url: "https://www.ych.ca.gov", coverage: "Yolo County waitlists" },
  { id: "onedegree", name: "1degree resource directory", url: "https://www.1degree.org/search?page=1&lat=37.775354&lng=-122.419101&state=California&tags=Senior%20housing", coverage: "Senior housing help and organizations near San Francisco. Its terms do not allow automatic reading without written permission" },
  { id: "sfseniors", name: "Openhouse San Francisco senior list", url: LIST_PAGE, coverage: "Senior-only properties from the latest monthly San Francisco list. Buildings that also admit younger people with disabilities are left out", load: () => fetchSeniorList("SF") },
];

const RECHECK_AFTER_MS = 60 * 60 * 1000;

const stable = (o: object) => JSON.stringify(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

async function save(sourceId: string, listings: Listing[]) {
  let added = 0;
  let changed = 0;
  const existing = new Map(
    (await db.select().from(opportunitiesTable).where(eq(opportunitiesTable.sourceId, sourceId))).map((r) => [r.id, r]),
  );
  for (const { id, ...data } of listings) {
    const old = existing.get(id);
    if (old && stable(old.data) === stable(data)) continue;
    if (old) changed++; else added++;
    await db.insert(opportunitiesTable).values({ id, sourceId, data })
      .onConflictDoUpdate({ target: opportunitiesTable.id, set: { data, updatedAt: new Date() } });
  }
  const ids = listings.map((l) => l.id);
  const gone = and(
    eq(opportunitiesTable.sourceId, sourceId),
    ids.length ? notInArray(opportunitiesTable.id, ids) : undefined,
  );
  // Leaving the approval records, monthly list or HUD's directory does not say why: a property may
  // no longer qualify as senior-only, so it is removed rather than shown as closed.
  if (["state", "approvals", "hud", "openhouse", "sfseniors"].includes(sourceId)) {
    await db.delete(opportunitiesTable).where(gone);
  } else {
    // A listing that leaves a portal is no longer taking applications there.
    const closed = (await db.select().from(opportunitiesTable).where(gone))
      .filter((r) => r.data.stage !== "waitlist_closed");
    for (const r of closed) {
      await db.update(opportunitiesTable)
        .set({ data: { ...r.data, stage: "waitlist_closed" }, updatedAt: new Date() })
        .where(inArray(opportunitiesTable.id, [r.id]));
      changed++;
    }
  }
  return { added, changed };
}

async function run() {
  const statuses = new Map((await db.select().from(sourceStatusTable)).map((s) => [s.id, s]));
  const due = SOURCES.filter((s) => {
    const last = statuses.get(s.id);
    // Failed sources are retried sooner.
    const wait = last?.status === "failed" ? 5 * 60 * 1000 : RECHECK_AFTER_MS;
    return s.load && (!last || Date.now() - last.lastCheckedAt.getTime() > wait);
  });
  const result = { checked: due.length > 0, added: 0, changed: 0, skipped: due.length === 0, failedSources: [] as string[] };
  await Promise.all(due.map(async (source) => {
    let status = "ok";
    try {
      const counts = await save(source.id, await source.load!());
      result.added += counts.added;
      result.changed += counts.changed;
    } catch (err) {
      status = "failed";
      result.failedSources.push(source.name);
      logger.error({ err, source: source.id }, "Source check failed");
    }
    const values = { status, lastCheckedAt: new Date() };
    await db.insert(sourceStatusTable).values({ id: source.id, ...values })
      .onConflictDoUpdate({ target: sourceStatusTable.id, set: values });
  }));
  return result;
}

let running: ReturnType<typeof run> | null = null;

/** Concurrent visitors share one check. */
export function refresh() {
  running ??= run().finally(() => { running = null; });
  return running;
}
