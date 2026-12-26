export function LoadProblem({
  what,
  onRetry,
}: {
  what: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-lg border-2 border-destructive bg-card p-6"
      data-testid="status-load-error"
    >
      <h2 className="text-2xl">We could not load {what}</h2>
      <p className="my-3">
        This is a problem on our side or with the internet connection. It does
        not mean there is no housing.
      </p>
      <button
        type="button"
        className="btn btn-solid"
        onClick={onRetry}
        data-testid="button-retry"
      >
        Try again
      </button>
    </div>
  );
}

export function LoadingRows() {
  return (
    <div role="status" data-testid="status-loading">
      <span className="sr-only">Loading</span>
      {[0, 1, 2].map((n) => (
        <div key={n} className="flex gap-5 border-t-2 border-border py-7">
          <div className="bone size-14 shrink-0" />
          <div className="flex-1 space-y-3">
            <div className="bone h-7 w-3/5" />
            <div className="bone h-5 w-2/5" />
            <div className="bone h-5 w-4/5" />
          </div>
        </div>
      ))}
    </div>
  );
}
