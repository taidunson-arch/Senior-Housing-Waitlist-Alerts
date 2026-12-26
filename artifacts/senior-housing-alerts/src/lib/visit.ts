import { createStored } from './stored';

interface Visit {
  /** When the previous visit ended. Null on a first visit. */
  previous: string | null;
  /** Last time this browser had the page open. */
  lastVisit: string | null;
}

// Reloading or reopening within this gap continues the same visit, so the
// "new" marks do not vanish just because someone refreshed the page.
const SAME_VISIT_MS = 30 * 60 * 1000;

const store = createStored<Visit>('senior-housing:visit', {
  previous: null,
  lastVisit: null,
});

function touch() {
  store.set({ ...store.get(), lastVisit: new Date().toISOString() });
}

function beginVisit() {
  const { previous, lastVisit } = store.get();
  const now = Date.now();
  const continuing =
    lastVisit !== null && now - Date.parse(lastVisit) < SAME_VISIT_MS;
  store.set({
    previous: continuing ? previous : lastVisit,
    lastVisit: new Date(now).toISOString(),
  });
}

beginVisit();
window.addEventListener('pagehide', touch);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') touch();
  else beginVisit();
});

export function usePreviousVisit() {
  return store.use().previous;
}

export function markAllSeen() {
  const now = new Date().toISOString();
  store.set({ previous: now, lastVisit: now });
}

/** True when a listing already seen has moved to another stage since then. */
export function hasChangedSince(
  item: { firstSeenAt: string; stageChangedAt?: string | null },
  previous: string | null,
) {
  return (
    !isNewSince(item.firstSeenAt, previous) &&
    !!item.stageChangedAt &&
    isNewSince(item.stageChangedAt, previous)
  );
}

export function isNewSince(firstSeenAt: string, previous: string | null) {
  return previous !== null && Date.parse(firstSeenAt) > Date.parse(previous);
}
