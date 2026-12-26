import type { ReactNode } from 'react';
import type { Opportunity } from '@workspace/api-client-react';
import { Bookmark, BookmarkCheck, ChevronDown, ExternalLink } from 'lucide-react';
import { StageHouse } from './house';
import { toggleFollow, type Follow } from '@/lib/follows';
import {
  applyLabel,
  formatDeadline,
  formatWhen,
  stageLabel,
} from '@/lib/housing';

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-5 sm:grid-cols-[11rem_1fr]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  );
}

export function OpportunityRow({
  item,
  isNew,
  isChanged,
  follow,
  expanded,
  onToggle,
}: {
  item: Opportunity;
  isNew: boolean;
  isChanged: boolean;
  follow: Follow | undefined;
  expanded: boolean;
  onToggle: () => void;
}) {
  const deadline = item.applicationDeadline
    ? formatDeadline(item.applicationDeadline)
    : null;
  const detailsId = `details-${item.id}`;
  const moved = follow && follow.stage !== item.stage;

  return (
    <article
      id={`home-${item.id}`}
      tabIndex={-1}
      className="grid gap-x-6 gap-y-4 border-t-2 border-border py-7 md:grid-cols-[3.500rem_1fr]"
      data-testid={`card-opportunity-${item.id}`}
    >
      <StageHouse stage={item.stage} className="hidden size-14 md:block" />
      <div className="min-w-0">
        <div className="flex items-start gap-4">
          <StageHouse stage={item.stage} className="size-12 md:hidden" />
          <div className="min-w-0">
            {isChanged && (
              <span
                className="mb-2 inline-block rounded bg-[hsl(var(--lamp))] px-2.5 py-0.5 font-bold"
                data-testid={`status-changed-${item.id}`}
              >
                Changed since your last visit: now {stageLabel(item.stage)}
              </span>
            )}
            {isNew && (
              <span
                className="mb-2 inline-block rounded bg-[hsl(var(--lamp))] px-2.5 py-0.5 font-bold"
                data-testid={`status-new-${item.id}`}
              >
                New since your last visit
              </span>
            )}
            <h3 className="text-2xl" data-testid={`text-name-${item.id}`}>
              {item.name}
            </h3>
            <p className="mt-1">
              {item.city ? `${item.city}, ` : ''}
              {item.county} County
            </p>
          </div>
        </div>

        {moved && (
          <p className="mt-4 rounded bg-accent px-4 py-2 font-semibold">
            Changed since you followed it: was {stageLabel(follow.stage)}, now{' '}
            {stageLabel(item.stage)}.
          </p>
        )}

        <dl className="mt-4 space-y-2">
          <Fact label="Stage">{stageLabel(item.stage)}</Fact>
          {item.timing && <Fact label="Expected timing">{item.timing}</Fact>}
          {deadline && (
            <Fact label="Apply by">
              {deadline.text}
              {deadline.passed && (
                <span className="block text-destructive">
                  This date has passed. Ask the property if they still take names.
                </span>
              )}
            </Fact>
          )}
          {item.rent && <Fact label="Rent as listed">{item.rent}</Fact>}
          <Fact label="Age rule">
            {item.minAge === null
              ? 'Not confirmed. Ask the property.'
              : `${item.minAge} and older`}
          </Fact>
          {item.units !== null && <Fact label="Number of homes">{item.units}</Fact>}
        </dl>

        {item.options && (
          <div className="mt-5">
            <h4 className="text-xl">Unit options in this building</h4>
            <ul className="mt-2">
              {item.options.map((option) => {
                const due = option.applicationDeadline
                  ? formatDeadline(option.applicationDeadline)
                  : null;
                const link = option.applyUrl ?? option.sourceUrl;
                return (
                  <li
                    key={option.id}
                    className="flex flex-col gap-3 border-t border-border py-4 sm:flex-row sm:items-center sm:justify-between"
                    data-testid={`option-${option.id}`}
                  >
                    <div className="min-w-0">
                      <p className="font-bold">{option.label}</p>
                      <p>
                        {stageLabel(option.stage)}.{' '}
                        {due ? `Apply by ${due.text}.` : 'No closing date listed.'}
                        {option.units !== null && ` Homes listed: ${option.units}.`}
                      </p>
                      {due?.passed && (
                        <p className="text-destructive">
                          This date has passed. Ask the property if they still take names.
                        </p>
                      )}
                      {option.rent && <p>Rent as listed: {option.rent}</p>}
                      {!item.incomeNote && option.incomeNote && <p>{option.incomeNote}</p>}
                    </div>
                    <a
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`btn shrink-0 ${option.stage === 'open' ? 'btn-solid' : 'btn-line'}`}
                      data-testid={`link-apply-${option.id}`}
                    >
                      {option.applyUrl ? applyLabel(option.stage) : 'View the listing'}
                      <ExternalLink aria-hidden="true" />
                      <span className="sr-only">for {option.label}, opens in a new tab</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {expanded && (
          <div id={detailsId} className="settle mt-5 rounded-lg bg-card p-5">
            <dl className="space-y-3">
              {item.address && <Fact label="Address">{item.address}</Fact>}
              {item.developer && <Fact label="Developer">{item.developer}</Fact>}
              {item.incomeNote && <Fact label="Income limits">{item.incomeNote}</Fact>}
              {item.notes && <Fact label="Notes">{item.notes}</Fact>}
              <Fact label="Information from">{item.sourceName}</Fact>
              <Fact label="First seen by us">{formatWhen(item.firstSeenAt)}</Fact>
              <Fact label="Last updated">{formatWhen(item.updatedAt)}</Fact>
            </dl>
            <p className="mt-4 border-t border-border pt-4">
              Confirm with the property that you qualify, on both age and
              income, before you apply.
            </p>
          </div>
        )}

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          {item.applyUrl && (
            <a
              href={item.applyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`btn ${item.stage === 'open' ? 'btn-solid' : 'btn-line'}`}
              data-testid={`link-apply-${item.id}`}
            >
              {applyLabel(item.stage)}
              <ExternalLink aria-hidden="true" />
              <span className="sr-only">for {item.name}, opens in a new tab</span>
            </a>
          )}
          <a
            href={item.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-line"
            data-testid={`link-source-${item.id}`}
          >
            Official source
            <ExternalLink aria-hidden="true" />
            <span className="sr-only">for {item.name}, opens in a new tab</span>
          </a>
          <button
            type="button"
            className="btn btn-line"
            aria-expanded={expanded}
            aria-controls={expanded ? detailsId : undefined}
            onClick={onToggle}
            data-testid={`button-details-${item.id}`}
          >
            {expanded ? 'Fewer details' : 'More details'}
            <span className="sr-only">about {item.name}</span>
            <ChevronDown
              aria-hidden="true"
              className={`transition-transform ${expanded ? 'rotate-180' : ''}`}
            />
          </button>
          <button
            type="button"
            className={`btn ${follow ? 'btn-lamp' : 'btn-line'}`}
            aria-pressed={Boolean(follow)}
            onClick={() => toggleFollow(item)}
            data-testid={`button-follow-${item.id}`}
          >
            {follow ? (
              <BookmarkCheck aria-hidden="true" />
            ) : (
              <Bookmark aria-hidden="true" />
            )}
            {follow ? 'Following' : 'Follow'}
            <span className="sr-only">{item.name}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
