import { db, opportunitiesTable, sourceStatusTable } from "@workspace/db";
import { and, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { newCheck } from "./fetch";
import { PORTAL_SOURCES, planSave } from "./plan-save";
import { logger } from "../logger";
import { fetchBloom, fetchSanFrancisco } from "./portals";
import { fetchStateFinancing } from "./state-financing";
import { fetchSeniorList, LIST_PAGE } from "./senior-list";
import { fetchHud, HUD_PAGE } from "./hud";
import { fetchApprovals, APPROVALS_PAGE } from "./approvals";
export { PORTAL_SOURCES };
import type { Listing } from "./types";

interface Source {
  id: string;
  name: string;
  url: string;
  coverage: string;
  /** `rejected` collects ids the source still has but that no longer qualify. */
  load?: (rejected: Set<string>) => Promise<Listing[]>;
  /** How long a successful check lasts. */
  hours?: number;
}

export const SOURCES: Source[] = [
  { id: "doorway", name: "Doorway Bay Area Housing Portal", url: "https://housingbayarea.mtc.ca.gov/listings", coverage: "Open listings across the Bay Area", hours: 1, load: (rejected) => fetchBloom("https://housingbayarea.mtc.ca.gov", "Doorway Bay Area Housing Portal", rejected) },
  { id: "sanjose", name: "San José Housing Portal", url: "https://housing.sanjoseca.gov/listings", coverage: "Open listings in San José and nearby", hours: 1, load: (rejected) => fetchBloom("https://housing.sanjoseca.gov", "San José Housing Portal", rejected) },
  { id: "sf", name: "San Francisco DAHLIA portal", url: "https://housing.sfgov.org/listings/for-rent", coverage: "City-program rentals in San Francisco", hours: 1, load: fetchSanFrancisco },
  { id: "state", name: "California tax credit application lists", url: "https://www.treasurer.ca.gov/ctcac/applications", coverage: "Early notice of new senior buildings in all eleven counties", hours: 6, load: fetchStateFinancing },
  { id: "approvals", name: "City and county approval records", url: APPROVALS_PAGE, coverage: "Early notice from city and county approvals and building permits in Sacramento and Yolo. Reported to the state once a year, so it can lag by a year or more", hours: 24, load: fetchApprovals },
  { id: "openhouse", name: "Openhouse senior housing list", url: LIST_PAGE, coverage: "Senior-only properties from the latest monthly All County list", hours: 6, load: (rejected) => fetchSeniorList("All County", rejected) },
  { id: "hud", name: "HUD senior property map", url: HUD_PAGE, coverage: "Existing HUD-assisted buildings for older adults in all eleven counties", hours: 24, load: fetchHud },
  { id: "shra", name: "Sacramento Housing and Redevelopment Agency", url: "https://www.shra.org", coverage: "Sacramento City and County waitlists" },
  { id: "yolo", name: "Yolo County Housing", url: "https://www.ych.ca.gov", coverage: "Yolo County waitlists" },
  { id: "onedegree", name: "1degree resource directory", url: "https://www.1degree.org/search?page=1&lat=37.775354&lng=-122.419101&state=California&tags=Senior%20housing", coverage: "Senior housing help and organizations near San Francisco. Its terms do not allow automatic reading without written permission" },
  { id: "sfseniors", name: "Openhouse San Francisco senior list", url: LIST_PAGE, coverage: "Senior-only properties from the latest monthly San Francisco list. Buildings that also admit younger people with disabilities are left out", hours: 6, load: (rejected) => fetchSeniorList("SF", rejected) },
];

/** Raise this when a reader's rules change, so every source is read again at once. */
const CHECK_VERSION = 2;
const RETRY_FAILED_MS = 5 * 60 * 1000;
/** A check that has not finished in this long is taken to have died. */
const CLAIM_MS = 5 * 60 * 1000;
async function save(sourceId: string, listings: Listing[], rejected: Set<string>) {
  return db.transaction(async (tx) => {
    const rows = await tx.select().from(opportunitiesTable).where(eq(opportunitiesTable.sourceId, sourceId));
    const { writes, remove, added, changed } = planSave(sourceId, rows, listings, rejected, new Date());
    if (writes.length) {
      await tx.insert(opportunitiesTable).values(writes).onConflictDoUpdate({
        target: opportunitiesTable.id,
        set: {
          data: sql`excluded.data`,
          updatedAt: sql`excluded.updated_at`,
          stageChangedAt: sql`excluded.stage_changed_at`,
          missedChecks: sql`excluded.missed_checks`,
        },
      });
    }
    if (remove.length) await tx.delete(opportunitiesTable).where(inArray(opportunitiesTable.id, remove));
    return { added, changed };
  });
}

/** Only one server instance may check a source at a time. */
async function claim(id: string) {
  await db.insert(sourceStatusTable).values({ id, status: "never", lastCheckedAt: new Date(0) }).onConflictDoNothing();
  const claimed = await db.update(sourceStatusTable).set({ claimedAt: new Date() })
    .where(and(
      eq(sourceStatusTable.id, id),
      or(isNull(sourceStatusTable.claimedAt), lt(sourceStatusTable.claimedAt, new Date(Date.now() - CLAIM_MS))),
    ))
    .returning();
  return claimed.length > 0;
}

async function run() {
  const statuses = new Map((await db.select().from(sourceStatusTable)).map((s) => [s.id, s]));
  const due = SOURCES.filter((s) => {
    const last = statuses.get(s.id);
    if (!s.load) return false;
    if (!last || last.version < CHECK_VERSION) return true;
    // Failed sources are retried sooner.
    const wait = last.status === "failed" ? RETRY_FAILED_MS : s.hours! * 60 * 60 * 1000;
    return Date.now() - last.lastCheckedAt.getTime() > wait;
  });
  const result = { checked: false, added: 0, changed: 0, skipped: true, failedSources: [] as string[] };
  if (due.length) newCheck();
  // Each source is saved as soon as it finishes; the page reloads while it waits.
  await Promise.all(due.map(async (source) => {
    if (!(await claim(source.id))) return;
    result.checked = true;
    result.skipped = false;
    let status = "ok";
    try {
      const rejected = new Set<string>();
      const counts = await save(source.id, await source.load!(rejected), rejected);
      result.added += counts.added;
      result.changed += counts.changed;
    } catch (err) {
      status = "failed";
      result.failedSources.push(source.name);
      logger.error({ err, source: source.id }, "Source check failed");
    }
    await db.update(sourceStatusTable)
      .set({ status, lastCheckedAt: new Date(), claimedAt: null, version: CHECK_VERSION })
      .where(eq(sourceStatusTable.id, source.id));
  }));
  return result;
}

let running: ReturnType<typeof run> | null = null;

/** Concurrent visitors share one check. */
export function refresh() {
  running ??= run().finally(() => { running = null; });
  return running;
}
