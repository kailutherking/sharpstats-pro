import type { BetPick } from "../../lib/gotdTypes";
import { AddToSlip, americanText, pctText, signedPct, StarRating } from "./gotdUi";

/** Player Prop of the Day: player, market, line, projection, EV, confidence and sportsbook. */
export function BestPropCard({ pick, note }: { pick: BetPick | null; note: string | null }) {
  return <div className="flex flex-col rounded-xl border border-line bg-surface-inset p-3">
    <p className="text-xs font-bold uppercase tracking-wide text-muted">Player prop of the day</p>
    {pick ? <>
      <p className="mt-1.5 text-sm font-bold leading-normal text-foreground">{pick.label}</p>
      <p className="mt-0.5 text-xs text-muted">{pick.game.label}</p>
      <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs tabular-nums">
        <span className="rounded-sm bg-surface-inset px-2 py-1"><span className="block text-muted">Line</span><span className="font-bold text-foreground">{pick.line}</span></span>
        <span className="rounded-sm bg-surface-inset px-2 py-1"><span className="block text-muted">Projection</span><span className="font-bold text-foreground">{pick.projection}</span></span>
        <span className="rounded-sm bg-surface-inset px-2 py-1"><span className="block text-muted">Edge</span><span className="font-bold text-accent">{pick.edgePoints !== null ? `${pick.edgePoints > 0 ? "+" : ""}${pick.edgePoints}` : "—"}</span></span>
        <span className="rounded-sm bg-surface-inset px-2 py-1"><span className="block text-muted">EV</span><span className="font-bold text-accent">{signedPct(pick.ev)}</span></span>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold tabular-nums text-foreground">{americanText(pick.american)} <span className="font-normal text-muted">at {pick.book.name}</span></span><StarRating stars={pick.stars} label={pick.rating} /></div>
      <p className="mt-1 text-xs tabular-nums text-muted">Confidence {pick.confidence}/100 · win {pctText(pick.winProbability, 0)}</p>
      <ul className="mt-2 space-y-0.5 text-xs leading-relaxed text-secondary">{pick.reasons.slice(0, 3).map((reason) => <li key={reason}>• {reason}</li>)}</ul>
      <div className="mt-auto pt-3"><AddToSlip pick={pick} compact /></div>
    </> : <p className="mt-2 text-xs leading-relaxed text-muted">{note ?? "No player prop qualifies right now."}</p>}
  </div>;
}
