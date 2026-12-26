import { useGetSummary } from '@workspace/api-client-react';
import { RefreshCw } from 'lucide-react';
import { Link } from 'wouter';
import { useSourceCheck } from '@/hooks/use-source-check';
import { countOf, formatWhen } from '@/lib/housing';

/** The honest record: when we last looked, what came of it, what we missed. */
export function CheckStatus() {
  const { data: summary, isLoading, isError } = useGetSummary();
  const { isChecking, result, couldNotCheck, failedNames, checkNow } =
    useSourceCheck();

  let outcome = '';
  if (isChecking) outcome = 'Checking the public sources now. This can take a moment.';
  else if (couldNotCheck)
    outcome = 'We could not check just now. Anything shown is from an earlier check.';
  else if (result?.skipped)
    outcome = 'The sources were checked very recently, so we did not check again.';
  else if (result?.checked)
    outcome =
      result.added + result.changed === 0
        ? 'That check found no changes.'
        : `That check found ${countOf(result.added, 'new listing', 'new listings')} and ${countOf(result.changed, 'update', 'updates')}.`;

  else if (result)
    outcome = 'That check did not finish. Anything shown is from an earlier check.';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <button
          type="button"
          className="btn btn-solid"
          onClick={checkNow}
          disabled={isChecking}
          data-testid="button-check-now"
        >
          <RefreshCw className={isChecking ? 'spin-slow' : ''} aria-hidden="true" />
          {isChecking ? 'Checking' : 'Check now'}
        </button>
        <p className="font-semibold" data-testid="text-last-checked">
          {isLoading
            ? 'Finding the last check'
            : isError
              ? 'Last check time unavailable'
              : summary?.lastCheckedAt
                ? `Last checked ${formatWhen(summary.lastCheckedAt)}`
                : 'Not checked yet'}
        </p>
      </div>
      <p role="status" className="text-muted-foreground" data-testid="status-check">
        {outcome}
      </p>
      {!isChecking && failedNames.length > 0 && (
        <div
          className="rounded-lg border-2 border-destructive bg-card p-4"
          data-testid="status-failed-sources"
        >
          <p className="font-semibold text-destructive">
            We could not read {countOf(failedNames.length, 'source', 'sources')}{' '}
            last time, so something may be missing.
          </p>
          <ul className="mt-2 list-disc pl-6">
            {failedNames.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
          <Link
            href="/sources"
            className="text-link mt-2 inline-block py-1"
            data-testid="link-failed-sources"
          >
            Open the sources and look yourself
          </Link>
        </div>
      )}
    </div>
  );
}
