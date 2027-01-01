import type { ReactNode } from "react";
import type { useAction } from "../../lib/useAction";

export const primaryButton = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-accent-solid px-4 py-2 text-xs font-bold text-on-accent aria-disabled:opacity-60 disabled:opacity-60";
export const quietButton = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-hover aria-disabled:opacity-60 disabled:opacity-60";
export const labelClass = "block text-xs text-muted";
export const sheetClass = "modal-sheet w-full rounded-t-2xl border border-line bg-panel p-5 text-foreground sm:w-[min(32rem,calc(100%-2rem))] sm:rounded-2xl";

export function ActionStatus({ action }: { action: Pick<ReturnType<typeof useAction>, "error" | "done"> }) {
  return <>
    <div role="status">{action.done && <p className="mt-2 text-xs text-secondary">{action.done}</p>}</div>
    {action.error && <p role="alert" className="mt-2 text-xs text-danger">{action.error}</p>}
  </>;
}

export function Card({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return <section className="min-w-0 rounded-2xl border border-line bg-panel p-5">
    <h3 className="text-sm font-semibold">{title}</h3>
    {hint && <p className="mt-1 text-xs leading-relaxed text-muted">{hint}</p>}
    <div className="mt-4">{children}</div>
  </section>;
}

/** Shown wherever picks are sold or browsed. */
export function PicksDisclosure({ paid = false }: { paid?: boolean }) {
  return <p className="rounded-xl border border-line bg-surface-inset px-4 py-3 text-[11px] leading-relaxed text-muted">
    Picks are the creator&apos;s opinions, and past results don&apos;t predict future ones.{paid && " Paying for picks doesn’t make them win."} SharpStats Pro isn&apos;t a sportsbook and takes no bets. For adults 21+ where sports betting is legal. If gambling stops being fun, call <a href="tel:1-800-426-2537" className="font-semibold text-accent underline">1-800-GAMBLER</a>.
  </p>;
}
