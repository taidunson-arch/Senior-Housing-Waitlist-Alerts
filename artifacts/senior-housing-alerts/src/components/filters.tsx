import type { CountyCount } from '@workspace/api-client-react';
import { Search, X } from 'lucide-react';
import { CountyHouse, StageHouse } from './house';
import { COUNTIES, STAGES, type Stage } from '@/lib/housing';

export interface Filters {
  county: string | null;
  stage: Stage | null;
  search: string;
  followingOnly: boolean;
}

export const NO_FILTERS: Filters = {
  county: null,
  stage: null,
  search: '',
  followingOnly: false,
};

export function FilterPanel({
  filters,
  onChange,
  counties,
  followCount,
}: {
  filters: Filters;
  onChange: (next: Filters) => void;
  counties: CountyCount[] | undefined;
  followCount: number;
}) {
  const all = {
    total: counties?.reduce((n, c) => n + c.total, 0) ?? 0,
    open: counties?.reduce((n, c) => n + c.open, 0) ?? 0,
  };
  const street = [
    { name: 'All counties', value: null as string | null, ...all },
    ...COUNTIES.map((name) => {
      const count = counties?.find((c) => c.county === name);
      return { name, value: name, total: count?.total ?? 0, open: count?.open ?? 0 };
    }),
  ];

  return (
    <div className="space-y-9">
      <fieldset>
        <legend className="text-xl font-bold">Which county?</legend>
        <p className="mb-5 mt-1">
          Lights are on where something is open now.
        </p>
        <div className="grid grid-cols-3 gap-y-5 sm:grid-cols-4 lg:grid-cols-6">
          {street.map((c, i) => {
            const active = filters.county === c.value;
            return (
              <button
                key={c.name}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ ...filters, county: c.value })}
                className="flex flex-col pt-1 text-center"
                data-testid={`button-county-${c.name.toLowerCase().replace(/ /g, '-')}`}
              >
                <CountyHouse index={i} lit={c.open > 0} />
                <span
                  className={`flex w-full flex-1 flex-col border-t-4 border-primary px-1 py-2 leading-tight ${
                    active ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'
                  }`}
                >
                  <span className="font-bold">{c.name}</span>
                  {counties && (
                    <span>
                      {c.total} listed
                      {c.open > 0 && <span className="block">{c.open} open</span>}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-4 text-xl font-bold">How far along?</legend>
        <div className="grid gap-2 md:grid-cols-2">
          <button
            type="button"
            aria-pressed={filters.stage === null}
            onClick={() => onChange({ ...filters, stage: null })}
            className={`flex min-h-16 items-center rounded-lg border-2 px-4 py-2 text-left font-bold ${
              filters.stage === null
                ? 'border-primary bg-accent'
                : 'border-border bg-card hover:border-primary'
            }`}
            data-testid="button-stage-all"
          >
            Every stage
          </button>
          {STAGES.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={filters.stage === s.id}
              onClick={() => onChange({ ...filters, stage: s.id })}
              className={`flex min-h-16 items-center gap-4 rounded-lg border-2 px-4 py-2 text-left leading-snug ${
                filters.stage === s.id
                  ? 'border-primary bg-accent'
                  : 'border-border bg-card hover:border-primary'
              }`}
              data-testid={`button-stage-${s.id}`}
            >
              <StageHouse stage={s.id} className="size-11" />
              <span>
                <span className="block font-bold">{s.label}</span>
                {s.meaning}
              </span>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid items-end gap-5 md:grid-cols-[1fr_auto]">
        <div>
          <label htmlFor="search" className="mb-2 block text-xl font-bold">
            Search by name, city or street
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 size-6 -translate-y-1/2"
            />
            <input
              id="search"
              type="search"
              value={filters.search}
              onChange={(e) => onChange({ ...filters, search: e.target.value })}
              className="h-14 w-full rounded-lg border-2 border-input bg-card pl-13 pr-14 text-lg"
              data-testid="input-search"
            />
            {filters.search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => onChange({ ...filters, search: '' })}
                className="absolute right-1 top-1/2 grid size-12 -translate-y-1/2 place-items-center"
                data-testid="button-clear-search"
              >
                <X aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        <label className="flex min-h-14 cursor-pointer items-center gap-3 text-lg font-semibold">
          <input
            type="checkbox"
            checked={filters.followingOnly}
            onChange={(e) =>
              onChange({ ...filters, followingOnly: e.target.checked })
            }
            className="size-7 accent-[hsl(var(--primary))]"
            data-testid="checkbox-following"
          />
          Only ones I follow ({followCount})
        </label>
      </div>
    </div>
  );
}
