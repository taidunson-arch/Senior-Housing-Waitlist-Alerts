import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetSummaryQueryKey,
  getListOpportunitiesQueryKey,
  getListSourcesQueryKey,
  useListSources,
  useRefreshSources,
  type RefreshResult,
} from '@workspace/api-client-react';

interface SourceCheck {
  isChecking: boolean;
  result: RefreshResult | undefined;
  couldNotCheck: boolean;
  /** Names of sources that could not be read last time. */
  failedNames: string[];
  checkNow: () => void;
}

const SourceCheckContext = createContext<SourceCheck | null>(null);

export function SourceCheckProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { data: sources } = useListSources();
  const { mutate, isPending, isError, data } = useRefreshSources({
    mutation: {
      onSuccess: (result) => {
        if (!result.checked) return undefined;
        return Promise.all(
          [
            getListOpportunitiesQueryKey(),
            getGetSummaryQueryKey(),
            getListSourcesQueryKey(),
          ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
        );
      },
    },
  });

  const mutateRef = useRef(mutate);
  mutateRef.current = mutate;

  // On page load, and on coming back to a tab left open for an hour or more.
  // The timer keeps StrictMode's double mount to one call.
  useEffect(() => {
    let checkedAt = 0;
    const check = () => {
      checkedAt = Date.now();
      mutateRef.current();
    };
    const onReturn = () => {
      if (document.visibilityState === 'visible' && Date.now() - checkedAt > 60 * 60 * 1000) check();
    };
    const timer = window.setTimeout(check, 0);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, []);

  // Each source is saved as it finishes, so show results while the rest are still being read.
  useEffect(() => {
    if (!isPending) return;
    const timer = window.setInterval(() => {
      for (const queryKey of [getListOpportunitiesQueryKey(), getGetSummaryQueryKey()]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [isPending, queryClient]);

  const value = useMemo<SourceCheck>(() => {
    const names = new Set<string>();
    data?.failedSources.forEach((failed) =>
      names.add(sources?.find((s) => s.id === failed)?.name ?? failed),
    );
    sources?.forEach((s) => {
      if (s.status === 'failed') names.add(s.name);
    });
    return {
      isChecking: isPending,
      result: data,
      couldNotCheck: isError,
      failedNames: [...names],
      checkNow: () => mutateRef.current(),
    };
  }, [data, sources, isPending, isError]);

  return (
    <SourceCheckContext.Provider value={value}>
      {children}
    </SourceCheckContext.Provider>
  );
}

export function useSourceCheck() {
  const value = useContext(SourceCheckContext);
  if (!value) throw new Error('useSourceCheck needs SourceCheckProvider');
  return value;
}
