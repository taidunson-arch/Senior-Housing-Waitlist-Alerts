import { useListSources, type Source } from '@workspace/api-client-react';
import { Check, ExternalLink } from 'lucide-react';
import { CheckStatus } from '@/components/check-status';
import { LoadingRows, LoadProblem } from '@/components/load-problem';
import { formatWhen } from '@/lib/housing';
import { createStored } from '@/lib/stored';

const handChecks = createStored<Record<string, string>>(
  'senior-housing:hand-checks',
  {},
);

function automaticStatus(source: Source) {
  const when = source.lastCheckedAt ? formatWhen(source.lastCheckedAt) : null;
  if (source.status === 'failed')
    return `Could not be read${when ? ` ${when}` : ' last time'}. Please look at it yourself.`;
  if (source.status === 'never' || !when) return 'Not checked yet.';
  return `Read successfully ${when}.`;
}

function SourceLink({ source }: { source: Source }) {
  return (
    <a
      href={source.url}
      target="_blank"
      rel="noopener noreferrer"
      className="btn btn-line"
      data-testid={`link-source-${source.id}`}
    >
      Open website
      <ExternalLink aria-hidden="true" />
      <span className="sr-only">of {source.name}, in a new tab</span>
    </a>
  );
}

export default function Sources() {
  const { data, isLoading, isError, refetch } = useListSources();
  const checked = handChecks.use();
  const automatic = data?.filter((s) => s.automatic) ?? [];
  const byHand = data?.filter((s) => !s.automatic) ?? [];

  return (
    <>
      <div className="shell grid gap-8 py-10 md:grid-cols-[1.200fr_1fr] md:gap-14 md:py-14">
        <div>
          <h1 className="text-4xl md:text-5xl">Where we look</h1>
          <p className="mt-4 text-lg">
            Everything here comes from public websites. We read some of them for
            you. Others need a person to look, and that is where family can help.
          </p>
        </div>
        <div className="md:pt-3">
          <CheckStatus />
        </div>
      </div>

      {isLoading && (
        <div className="shell pb-14">
          <LoadingRows />
        </div>
      )}
      {isError && !data && (
        <div className="shell pb-14">
          <LoadProblem what="the sources" onRetry={() => void refetch()} />
        </div>
      )}

      {data && (
        <>
          <section className="bg-secondary py-12" aria-labelledby="hand-heading">
            <div className="shell">
              <h2 id="hand-heading" className="text-3xl md:text-4xl">
                Please check these by hand
              </h2>
              <p className="mb-7 mt-3 max-w-2xl text-lg">
                We do not read these websites, so new homes there will not show
                up as alerts. Share them out in the family, and press “I checked
                today” to keep track in this browser.
              </p>
              {byHand.length === 0 && (
                <p className="font-semibold">There are none to check by hand right now.</p>
              )}
              <ul>
                {byHand.map((source) => (
                  <li
                    key={source.id}
                    className="grid gap-4 border-t-2 border-primary/25 py-6 md:grid-cols-[1fr_auto] md:items-center"
                    data-testid={`row-source-${source.id}`}
                  >
                    <div className="max-w-xl">
                      <h3 className="text-2xl">{source.name}</h3>
                      <p className="mt-1">{source.coverage}</p>
                      <p className="mt-1 font-semibold" role="status">
                        {checked[source.id]
                          ? `You checked ${formatWhen(checked[source.id])}.`
                          : 'You have not marked this as checked.'}
                      </p>
                    </div>
                    <div className="flex flex-col gap-3 sm:flex-row md:flex-col">
                      <SourceLink source={source} />
                      <button
                        type="button"
                        className="btn btn-solid"
                        onClick={() =>
                          handChecks.set({
                            ...checked,
                            [source.id]: new Date().toISOString(),
                          })
                        }
                        data-testid={`button-hand-checked-${source.id}`}
                      >
                        <Check aria-hidden="true" />
                        I checked today
                        <span className="sr-only">: {source.name}</span>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="shell py-12" aria-labelledby="auto-heading">
            <h2 id="auto-heading" className="text-3xl md:text-4xl">
              We check these for you
            </h2>
            <p className="mb-7 mt-3 max-w-2xl text-lg">
              Checks happen when someone opens this page, or presses “Check
              now”. We do not send texts or emails, so please keep looking in.
            </p>
            {automatic.length === 0 && (
              <p className="font-semibold">No sources are checked automatically right now.</p>
            )}
            <ul className="grid gap-x-12 md:grid-cols-2">
              {automatic.map((source) => (
                <li
                  key={source.id}
                  className="flex flex-col items-start gap-3 border-t-2 border-border py-6"
                  data-testid={`row-source-${source.id}`}
                >
                  <h3 className="text-2xl">{source.name}</h3>
                  <p>{source.coverage}</p>
                  <p
                    className={`font-semibold ${source.status === 'failed' ? 'text-destructive' : ''}`}
                    data-testid={`status-source-${source.id}`}
                  >
                    {automaticStatus(source)}
                  </p>
                  <SourceLink source={source} />
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}
