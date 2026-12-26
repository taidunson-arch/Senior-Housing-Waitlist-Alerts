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

export function toggleFollow(item: Opportunity) {
  if (store.get()[item.id]) unfollow(item.id);
  else
    store.set({
      ...store.get(),
      [item.id]: { name: item.name, stage: item.stage },
    });
}
