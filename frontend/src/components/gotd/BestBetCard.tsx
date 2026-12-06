import type { BetPick } from "../../lib/gotdTypes";
import { AddToSlip, americanText, pctText, signedPct, startText, StarRating } from "./gotdUi";

/** One "best bet" slot (overall, underdog, total, same game parlay). */
export function BestBetCard({ title, pick, empty }: { title: string; pick: BetPick | null; empty: string }) {
  return <div className="flex flex-col rounded-xl border border-line bg-surface-inset p-3">
    <p className="text-xs font-bold uppercase tracking-wide text-muted">{title}</p>
    {pick ? <>
      <p className="mt-1.5 text-sm font-bold leading-normal text-foreground">{pick.label}</p>
      <p className="mt-0.5 text-xs text-muted">{pick.game.label} · {startText(pick.game.start)}</p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold tabular-nums text-foreground">{americanText(pick.american)} <span className="font-normal text-muted">at {pick.book.name}</span></span><StarRating stars={pick.stars} label={pick.rating} /></div>
      <div className="mt-2 grid grid-cols-3 gap-1 text-center text-xs tabular-nums">
        <span className="rounded-sm bg-surface-inset py-1"><span className="block text-muted">EV</span><span className="font-bold text-accent">{signedPct(pick.ev)}</span></span>
        <span className="rounded-sm bg-surface-inset py-1"><span className="block text-muted">Win</span><span className="font-bold text-foreground">{pctText(pick.winProbability, 0)}</span></span>
        <span className="rounded-sm bg-surface-inset py-1"><span className="block text-muted">Conf.</span><span className="font-bold text-foreground">{pick.confidence}</span></span>
      </div>
      <p className="mt-2 text-xs text-muted">Model: {pick.projection}</p>
      {pick.reasons.length > 0 && <ul className="mt-2 space-y-0.5 text-xs leading-relaxed text-secondary">{pick.reasons.slice(0, 3).map((reason) => <li key={reason}>• {reason}</li>)}</ul>}
      <div className="mt-auto pt-3"><AddToSlip pick={pick} compact /></div>
    </> : <p className="mt-2 text-xs leading-relaxed text-muted">{empty}</p>}
  </div>;
}
