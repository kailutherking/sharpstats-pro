import type { BetPick } from "../../lib/gotdTypes";
import { AddToSlip, americanText, pctText, signedPct, StarRating } from "./gotdUi";

/** Player Prop of the Day: player, market, line, projection, EV, confidence and sportsbook. */
export function BestPropCard({ pick, note }: { pick: BetPick | null; note: string | null }) {
  return <div className="flex flex-col rounded-xl border border-line bg-[#0e1416] p-3">
    <p className="text-[9px] font-bold uppercase tracking-wider text-muted">Player prop of the day</p>
    {pick ? <>
      <p className="mt-1.5 text-sm font-bold leading-snug text-white">{pick.label}</p>
      <p className="mt-0.5 truncate text-[10px] text-muted">{pick.game.label}</p>
      <div className="mt-2 grid grid-cols-2 gap-1.5 text-[10px]">
        <span className="rounded-sm bg-[#131a1d] px-2 py-1"><span className="block text-muted">Line</span><span className="font-bold text-white">{pick.line}</span></span>
        <span className="rounded-sm bg-[#131a1d] px-2 py-1"><span className="block text-muted">Projection</span><span className="font-bold text-white">{pick.projection}</span></span>
        <span className="rounded-sm bg-[#131a1d] px-2 py-1"><span className="block text-muted">Edge</span><span className="font-bold text-lime">{pick.edgePoints !== null ? `${pick.edgePoints > 0 ? "+" : ""}${pick.edgePoints}` : "—"}</span></span>
        <span className="rounded-sm bg-[#131a1d] px-2 py-1"><span className="block text-muted">EV</span><span className="font-bold text-lime">{signedPct(pick.ev)}</span></span>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2"><span className="text-xs font-semibold text-white">{americanText(pick.american)} <span className="font-normal text-muted">at {pick.book.name}</span></span><StarRating stars={pick.stars} label={pick.rating} /></div>
      <p className="mt-1 text-[10px] text-muted">Confidence {pick.confidence}/100 · win {pctText(pick.winProbability, 0)}</p>
      <ul className="mt-2 space-y-0.5 text-[10px] leading-relaxed text-[#c9d2cf]">{pick.reasons.slice(0, 3).map((reason) => <li key={reason}>• {reason}</li>)}</ul>
      <div className="mt-auto pt-3"><AddToSlip pick={pick} compact /></div>
    </> : <p className="mt-2 text-[11px] leading-relaxed text-muted">{note ?? "No player prop qualifies right now."}</p>}
  </div>;
}
