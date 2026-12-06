import type { BetPick } from "../../lib/gotdTypes";
import { pctText, signedPct, StarRating } from "./gotdUi";

/** How the Best Bet engine sees a pick: probabilities, EV, edge, confidence and risk. */
export function ModelConfidenceCard({ pick }: { pick: BetPick }) {
  const bar = (value: number, tone: string) => <div className="mt-1 h-1.5 rounded-full bg-surface-muted"><div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.max(3, Math.min(100, value))}%` }} /></div>;
  return <div className="rounded-xl border border-line bg-surface-inset p-3">
    <div className="flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-wide text-muted">Model</p><StarRating stars={pick.stars} label={pick.rating} /></div>
    <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
      <div><p className="text-xs text-muted">Win probability</p><p className="font-bold tabular-nums text-foreground">{pctText(pick.winProbability)}</p></div>
      <div><p className="text-xs text-muted">Expected value</p><p className={`font-bold tabular-nums ${pick.ev > 0 ? "text-accent" : "text-danger"}`}>{signedPct(pick.ev)}</p></div>
      <div><p className="text-xs text-muted">Edge</p><p className="font-bold tabular-nums text-foreground">{signedPct(pick.edge)}</p></div>
    </div>
    <div className="mt-3 space-y-2 text-xs text-muted">
      <div><div className="flex justify-between"><span>Confidence</span><span className="font-semibold text-foreground">{pick.confidence}/100</span></div>{bar(pick.confidence, "bg-accent")}</div>
      <div><div className="flex justify-between"><span>Risk</span><span className="font-semibold text-foreground">{pick.risk}/100</span></div>{bar(pick.risk, pick.risk >= 60 ? "bg-danger" : pick.risk >= 40 ? "bg-warning" : "bg-info")}</div>
    </div>
    <p className="mt-3 text-xs leading-relaxed text-muted">Stat model {pctText(pick.modelProbability)}{pick.marketProbability !== null ? ` · no-vig market ${pctText(pick.marketProbability)}` : ""} · blended {pctText(pick.winProbability)}. Confidence rates how well the evidence agrees; it isn&apos;t a win probability.</p>
  </div>;
}
