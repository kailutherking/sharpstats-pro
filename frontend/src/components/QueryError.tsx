export function QueryError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div className="rounded-lg border border-danger-border px-4 py-3 text-sm">
    <p role="alert">{message}</p>
    <button type="button" onClick={onRetry} className="mt-2 rounded-sm text-sm font-semibold text-accent underline underline-offset-2">Retry</button>
  </div>;
}
