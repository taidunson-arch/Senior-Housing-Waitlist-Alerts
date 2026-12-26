import type { Opportunity } from '@workspace/api-client-react';
import { createStored } from './stored';

export interface Follow {
  name: string;
  stage: Opportunity['stage'];
}

const store = createStored<Record<string, Follow>>(
  'senior-housing:following',
  {},
);

export const useFollows = store.use;

export function unfollow(id: string) {
  const next = { ...store.get() };
  delete next[id];
  store.set(next);
}

/** Every id this card stands for, including unit options once followed alone. */
export function idsOf(item: Opportunity) {
  return [item.id, ...(item.options ?? []).map((o) => o.id)];
}

export function followOf(item: Opportunity, follows: Record<string, Follow>) {
  return idsOf(item).map((id) => follows[id]).find(Boolean);
}

export function toggleFollow(item: Opportunity) {
  if (followOf(item, store.get())) idsOf(item).forEach(unfollow);
  else
    store.set({
      ...store.get(),
      [item.id]: { name: item.name, stage: item.stage },
    });
}
