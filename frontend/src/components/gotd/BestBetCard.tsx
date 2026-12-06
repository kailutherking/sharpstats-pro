import type { BetPick } from "../../lib/gotdTypes";
import { AddToSlip, americanText, pctText, signedPct, startText, StarRating } from "./gotdUi";

/** One "best bet" slot (overall, underdog, total, same game parlay). */
export function BestBetCard({ title, pick, empty }: { title: string; pick: BetPick | null; empty: string }) {
  return <div className="flex flex-col rounded-xl border border-line bg-[#0e1416] p-3">
    <p className="text-[9px] font-bold uppercase tracking-wider text-muted">{title}</p>
    {pick ? <>
      <p className="mt-1.5 text-sm font-bold leading-snug text-white">{pick.label}</p>
      <p className="mt-0.5 truncate text-[10px] text-muted" title={pick.game.label}>{pick.game.label} · {startText(pick.game.start)}</p>
      <div className="mt-2 flex items-center justify-between gap-2"><span className="text-xs font-semibold text-white">{americanText(pick.american)} <span className="font-normal text-muted">at {pick.book.name}</span></span><StarRating stars={pick.stars} label={pick.rating} /></div>
      <div className="mt-2 grid grid-cols-3 gap-1 text-center text-[10px]">
        <span className="rounded-sm bg-[#131a1d] py-1"><span className="block text-muted">EV</span><span className="font-bold text-lime">{signedPct(pick.ev)}</span></span>
        <span className="rounded-sm bg-[#131a1d] py-1"><span className="block text-muted">Win</span><span className="font-bold text-white">{pctText(pick.winProbability, 0)}</span></span>
        <span className="rounded-sm bg-[#131a1d] py-1"><span className="block text-muted">Conf.</span><span className="font-bold text-white">{pick.confidence}</span></span>
      </div>
      <p className="mt-2 text-[10px] text-muted">Model: {pick.projection}</p>
      {pick.reasons.length > 0 && <ul className="mt-2 space-y-0.5 text-[10px] leading-relaxed text-[#c9d2cf]">{pick.reasons.slice(0, 3).map((reason) => <li key={reason}>• {reason}</li>)}</ul>}
      <div className="mt-auto pt-3"><AddToSlip pick={pick} compact /></div>
    </> : <p className="mt-2 text-[11px] leading-relaxed text-muted">{empty}</p>}
  </div>;
}
