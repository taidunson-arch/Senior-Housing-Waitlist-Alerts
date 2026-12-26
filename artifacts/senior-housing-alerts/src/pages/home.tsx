import { useEffect, useMemo, useState } from 'react';
import {
  useGetSummary,
  useListOpportunities,
  type Opportunity,
} from '@workspace/api-client-react';
import { ArrowDown } from 'lucide-react';
import { Link } from 'wouter';
import { CheckStatus } from '@/components/check-status';
import { FilterPanel, NO_FILTERS } from '@/components/filters';
import { StageHouse } from '@/components/house';
import { LoadingRows, LoadProblem } from '@/components/load-problem';
import { OpportunityRow } from '@/components/opportunity-row';
import { followOf, idsOf, unfollow, useFollows } from '@/lib/follows';
import { countOf, formatWhen, stageLabel, type Stage } from '@/lib/housing';
import { hasChangedSince, isNewSince, markAllSeen, usePreviousVisit } from '@/lib/visit';

const GROUPS: { id: string; title: string; intro: string; stages: Stage[] }[] = [
  {
    id: 'open',
    title: 'Open now',
    intro: 'These are listed as taking applications or waitlist names. Check with the property soon, because lists can close quickly.',
    stages: ['open'],
  },
  {
    id: 'soon',
    title: 'Opening soon',
    intro: 'Not open yet. Get your papers together now and watch the official source.',
    stages: ['opening_soon'],
  },
  {
    id: 'ask',
    title: 'Call to ask',
    intro: 'We do not know whether these are taking names. Phone the property to ask.',
    stages: ['ask'],
  },
  {
    id: 'early',
    title: 'Early on the horizon',
    intro: 'None of these is taking applications yet. Plans, dates and rules can still change. Follow the ones you like and look back.',
    stages: ['funded', 'planned'],
  },
  {
    id: 'closed',
    title: 'Waitlist closed',
    intro: 'Not taking new names. Waitlists sometimes reopen, so these are worth remembering.',
    stages: ['waitlist_closed'],
  },
];

const FIRST_SHOWN = 8;

export default function Home() {
  const { data: items, isLoading, isError, refetch } = useListOpportunities();
  const { data: summary } = useGetSummary();
  const previousVisit = usePreviousVisit();
  const follows = useFollows();

  const [filters, setFilters] = useState(NO_FILTERS);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [showAll, setShowAll] = useState<Record<string, boolean>>({});
  const [jumpTo, setJumpTo] = useState<string | null>(null);

  const newItems = useMemo(
    () =>
      (items ?? []).filter(
        (i) =>
          isNewSince(i.firstSeenAt, previousVisit) ||
          hasChangedSince(i, previousVisit),
      ),
    [items, previousVisit],
  );

  const shown = useMemo(() => {
    const words = filters.search.toLowerCase().split(/\s+/).filter(Boolean);
    return (items ?? []).filter((i) => {
      if (filters.county && i.county !== filters.county) return false;
      if (filters.stage && i.stage !== filters.stage) return false;
      if (filters.followingOnly && !followOf(i, follows)) return false;
      const text = [i.name, i.city, i.county, i.address, i.developer, ...(i.options ?? []).map((o) => o.label)]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [items, filters, follows]);

  const missingFollows = items
    ? Object.entries(follows).filter(([id]) => !items.some((i) => idsOf(i).includes(id)))
    : [];

  useEffect(() => {
    if (!jumpTo) return;
    const row = document.getElementById(`home-${jumpTo}`);
    row?.scrollIntoView({ block: 'start' });
    row?.focus({ preventScroll: true });
    setJumpTo(null);
  }, [jumpTo]);

  function openItem(item: Opportunity) {
    const group = GROUPS.find((g) => g.stages.includes(item.stage));
    setFilters(NO_FILTERS);
    if (group) setShowAll((s) => ({ ...s, [group.id]: true }));
    setExpanded((e) => ({ ...e, [item.id]: true }));
    setJumpTo(item.id);
  }

  const filtering =
    filters.county !== null ||
    filters.stage !== null ||
    filters.followingOnly ||
    filters.search.trim() !== '';

  let headline = 'Having a look for you';
  let message = 'Bringing up the latest list.';
  if (isError && !items) {
    headline = 'We can’t reach the list right now';
    message = 'Please try again in a moment.';
  } else if (items && previousVisit === null) {
    headline = 'We’ll keep an eye out from here';
    message =
      'This is your first visit in this browser, so nothing is marked new. Next time you come back, we’ll show you what has appeared since.';
  } else if (items && previousVisit) {
    headline =
      newItems.length > 0
        ? `${newItems.length} new or changed since you last looked`
        : 'Nothing new or changed since you last looked';
    message = `You last looked ${formatWhen(previousVisit)}.`;
  }

  return (
    <>
      <section className="shell grid items-center gap-10 py-9 md:grid-cols-[1.250fr_1fr] md:gap-14 md:py-14">
        <div>
          <h1 className="text-4xl md:text-5xl" data-testid="text-headline">
            {headline}
          </h1>
          <p className="mt-4 text-lg">{message}</p>
          <p className="mb-7 mt-3 text-lg">
            We watch public notices for affordable homes for older adults, from
            the first plans to the day applications open, in the Bay Area,
            Sacramento and Yolo.
          </p>
          <CheckStatus />
        </div>

        {/* The view from the lookout's window */}
        <div aria-hidden="true" className="px-2 md:px-0">
          <div className="relative aspect-[5/3] overflow-hidden rounded-t border-[12px] border-card bg-[hsl(214_36%_48%)] md:aspect-[4/5]">
            <img
              src={`${import.meta.env.BASE_URL}images/dusk-street.jpg`}
              alt=""
              className="size-full object-cover object-[50%_65%]"
            />
            <span className="absolute inset-y-0 left-1/2 w-2.5 -translate-x-1/2 bg-card" />
            <span className="absolute inset-x-0 top-[38%] h-2.5 bg-card" />
          </div>
          <div className="-mx-3 h-5 rounded-b bg-primary" />
        </div>
      </section>

      {newItems.length > 0 && (
        <section className="bg-accent py-10" aria-labelledby="new-heading">
          <div className="shell">
            <h2 id="new-heading" className="text-3xl">
              Here is what’s new or changed
            </h2>
            <ul className="mb-6 mt-5">
              {newItems.slice(0, 8).map((item) => (
                <li key={item.id} className="border-t-2 border-primary/25 last:border-b-2">
                  <button
                    type="button"
                    onClick={() => openItem(item)}
                    className="group flex w-full items-center gap-4 py-4 text-left"
                    data-testid={`button-new-${item.id}`}
                  >
                    <StageHouse stage={item.stage} className="size-12" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xl font-bold underline-offset-4 group-hover:underline">
                        {item.name}
                      </span>
                      <span className="block">
                        {item.city ? `${item.city}, ` : ''}
                        {item.county} County. {stageLabel(item.stage)}.
                      </span>
                    </span>
                    <ArrowDown
                      aria-hidden="true"
                      className="size-7 shrink-0 transition-transform group-hover:translate-y-1"
                    />
                  </button>
                </li>
              ))}
            </ul>
            {newItems.length > 8 && (
              <p className="mb-5 text-lg">
                And {newItems.length - 8} more, marked in the lists below.
              </p>
            )}
            <button
              type="button"
              className="btn btn-line"
              onClick={markAllSeen}
              data-testid="button-mark-seen"
            >
              I have seen these
            </button>
          </div>
        </section>
      )}

      <section className="shell pt-12" aria-labelledby="look-heading">
        <h2 id="look-heading" className="text-3xl md:text-4xl">
          Look around
        </h2>
        {summary && (
          <p className="mb-8 mt-3 text-lg" data-testid="text-summary">
            {countOf(summary.total, 'place', 'places')} on the list:{' '}
            {summary.open} open now, {summary.openingSoon} opening soon and{' '}
            {summary.early} still in the early stages.
          </p>
        )}
        <FilterPanel
          filters={filters}
          onChange={setFilters}
          counties={summary?.counties}
          followCount={Object.keys(follows).length}
        />
      </section>

      <div className="shell pb-16 pt-10">
        {isLoading && <LoadingRows />}
        {isError && !items && (
          <LoadProblem what="the housing list" onRetry={() => void refetch()} />
        )}

        {items && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-secondary px-5 py-4">
              <p role="status" className="text-lg font-bold" data-testid="text-result-count">
                Showing {countOf(shown.length, 'place', 'places')}
                {filters.county ? ` in ${filters.county} County` : ''}
              </p>
              {filtering && (
                <button
                  type="button"
                  className="btn btn-line"
                  onClick={() => setFilters(NO_FILTERS)}
                  data-testid="button-clear-filters"
                >
                  Show everything
                </button>
              )}
            </div>

            {missingFollows.map(([id, follow]) => (
              <div
                key={id}
                className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-border bg-card px-5 py-4"
                data-testid={`status-missing-${id}`}
              >
                <p className="max-w-xl">
                  <strong>{follow.name}</strong>, which you follow, is no longer
                  on our list. Contact the property to ask where it stands.
                </p>
                <button
                  type="button"
                  className="btn btn-line"
                  onClick={() => unfollow(id)}
                  data-testid={`button-unfollow-${id}`}
                >
                  Stop following
                </button>
              </div>
            ))}

            {shown.length === 0 && (
              <div className="flex flex-col items-start gap-5 py-12 sm:flex-row" data-testid="status-empty">
                <StageHouse stage="planned" className="size-20" />
                <div className="max-w-xl">
                  <h2 className="text-2xl">
                    {filtering ? 'No places match that' : 'Nothing on the list yet'}
                  </h2>
                  <p className="mt-2">
                    {filters.followingOnly && Object.keys(follows).length === 0
                      ? 'You are not following any places yet. Choose “Follow” on a place you like and it will be kept here.'
                      : filtering
                        ? 'Try another county or choose “Show everything”. New places can appear at any time.'
                        : 'Try “Check now” above, or look at the sources to check by hand.'}
                  </p>
                  <Link
                    href="/sources"
                    className="text-link mt-3 inline-block py-1"
                    data-testid="link-empty-sources"
                  >
                    See sources you can check yourself
                  </Link>
                </div>
              </div>
            )}

            {GROUPS.map((group) => {
              const rows = group.stages.flatMap((stage) =>
                shown.filter((i) => i.stage === stage),
              );
              if (rows.length === 0) return null;
              const visible = showAll[group.id] ? rows : rows.slice(0, FIRST_SHOWN);
              return (
                <section key={group.id} className="pt-12" aria-labelledby={`group-${group.id}`}>
                  <h2 id={`group-${group.id}`} className="text-3xl md:text-4xl">
                    {group.title}{' '}
                    <span className="font-sans text-2xl text-muted-foreground">
                      ({rows.length})
                    </span>
                  </h2>
                  <p className="mb-6 mt-2 max-w-2xl text-lg">{group.intro}</p>
                  {visible.map((item) => (
                    <OpportunityRow
                      key={item.id}
                      item={item}
                      isNew={isNewSince(item.firstSeenAt, previousVisit)}
                      isChanged={hasChangedSince(item, previousVisit)}
                      follow={followOf(item, follows)}
                      expanded={Boolean(expanded[item.id])}
                      onToggle={() =>
                        setExpanded((e) => ({ ...e, [item.id]: !e[item.id] }))
                      }
                    />
                  ))}
                  {visible.length < rows.length && (
                    <button
                      type="button"
                      className="btn btn-solid w-full sm:w-auto"
                      onClick={() => setShowAll((s) => ({ ...s, [group.id]: true }))}
                      data-testid={`button-show-all-${group.id}`}
                    >
                      Show {rows.length - visible.length} more in {group.title}
                    </button>
                  )}
                </section>
              );
            })}
          </>
        )}
      </div>
    </>
  );
}
