import type { opportunitiesTable } from "@workspace/db";
import type { Listing } from "./types";

type Stored = typeof opportunitiesTable.$inferSelect;

/** A listing must be missing from this many checks in a row before it is acted on. */
const MISSES_BEFORE_REMOVAL = 2;
const KEEP_CLOSED_MS = 90 * 86_400_000;
export const PORTAL_SOURCES = new Set(["doorway", "sanjose", "sf"]);

const stable = (o: object) => JSON.stringify(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

/** What one successful check of a source changes among its stored rows. */
export function planSave(sourceId: string, rows: Stored[], listings: Listing[], rejected: Set<string>, now: Date) {
  let added = 0;
  let changed = 0;
  const existing = new Map(rows.map((r) => [r.id, r]));
  const incoming = new Map(listings.map(({ id, ...data }) => [id, data]));
  const writes: Stored[] = [];
  const remove: string[] = [];
  for (const [id, data] of incoming) {
    const old = existing.get(id);
    const same = !!old && stable(old.data) === stable(data);
    if (same && !old.missedChecks) continue;
    if (!old) added++;
    else if (!same) changed++;
    writes.push({
      id, sourceId, data,
      firstSeenAt: old?.firstSeenAt ?? now,
      updatedAt: same ? old.updatedAt : now,
      stageChangedAt: old && old.data.stage !== data.stage ? now : old?.stageChangedAt ?? null,
      missedChecks: 0,
    });
  }
  for (const old of existing.values()) {
    if (incoming.has(old.id)) continue;
    const missed = old.missedChecks + 1;
    // Left out on purpose (a set-aside, or no longer senior-only): remove at once.
    if (rejected.has(old.id)) remove.push(old.id);
    else if (missed < MISSES_BEFORE_REMOVAL) writes.push({ ...old, missedChecks: missed });
    // Leaving the approval records, monthly list or HUD's directory does not say
    // why, so the property is removed rather than shown as closed.
    else if (!PORTAL_SOURCES.has(sourceId)) remove.push(old.id);
    // A listing that leaves a portal is no longer taking applications there.
    else if (old.data.stage !== "waitlist_closed") {
      changed++;
      writes.push({
        ...old, data: { ...old.data, stage: "waitlist_closed" },
        updatedAt: now, stageChangedAt: now, missedChecks: missed,
      });
    } else if (now.getTime() - old.updatedAt.getTime() > KEEP_CLOSED_MS) remove.push(old.id);
  }
  return { writes, remove, added, changed };
}
