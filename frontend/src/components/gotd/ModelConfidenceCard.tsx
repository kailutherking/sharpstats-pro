import type { BetPick } from "../../lib/gotdTypes";
import { pctText, signedPct, StarRating } from "./gotdUi";

/** How the Best Bet engine sees a pick: probabilities, EV, edge, confidence and risk. */
export function ModelConfidenceCard({ pick }: { pick: BetPick }) {
  const bar = (value: number, tone: string) => <div className="mt-1 h-1.5 rounded-full bg-[#252e31]"><div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.max(3, Math.min(100, value))}%` }} /></div>;
  return <div className="rounded-xl border border-line bg-[#0e1416] p-3">
    <div className="flex items-center justify-between"><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Model</p><StarRating stars={pick.stars} label={pick.rating} /></div>
    <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
      <div><p className="text-[9px] text-muted">Win probability</p><p className="font-bold text-white">{pctText(pick.winProbability)}</p></div>
      <div><p className="text-[9px] text-muted">Expected value</p><p className={`font-bold ${pick.ev > 0 ? "text-lime" : "text-rose-400"}`}>{signedPct(pick.ev)}</p></div>
      <div><p className="text-[9px] text-muted">Edge</p><p className="font-bold text-white">{signedPct(pick.edge)}</p></div>
    </div>
    <div className="mt-3 space-y-2 text-[10px] text-muted">
      <div><div className="flex justify-between"><span>Confidence</span><span className="font-semibold text-white">{pick.confidence}/100</span></div>{bar(pick.confidence, "bg-lime")}</div>
      <div><div className="flex justify-between"><span>Risk</span><span className="font-semibold text-white">{pick.risk}/100</span></div>{bar(pick.risk, pick.risk >= 60 ? "bg-rose-400" : pick.risk >= 40 ? "bg-amber-300" : "bg-sky-300")}</div>
    </div>
    <p className="mt-3 text-[10px] leading-relaxed text-muted">Stat model {pctText(pick.modelProbability)}{pick.marketProbability !== null ? ` · no-vig market ${pctText(pick.marketProbability)}` : ""} · blended {pctText(pick.winProbability)}. Confidence rates how well the evidence agrees; it isn&apos;t a win probability.</p>
  </div>;
}
