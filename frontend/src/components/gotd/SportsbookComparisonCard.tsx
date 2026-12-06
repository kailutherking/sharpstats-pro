import type { BookQuote } from "../../lib/gotdTypes";
import { americanText, signedPct } from "./gotdUi";

/** Every sportsbook pricing the pick: best line, best odds and best value at the model's probability. */
export function SportsbookComparisonCard({ quotes, retired }: { quotes: Array<BookQuote>; retired?: Array<string> }) {
  if (!quotes.length) { return null; }
  const bestOdds = Math.max(...quotes.map((q) => q.decimal));
  const values = quotes.map((q) => q.ev).filter((ev): ev is number => ev !== null);
  const bestValue = values.length ? Math.max(...values) : null;
  return <div className="overflow-hidden rounded-xl border border-line">
    <table className="w-full text-left text-[11px]">
      <thead><tr className="bg-[#0e1416] text-[9px] uppercase tracking-wider text-muted"><th className="px-3 py-2">Sportsbook</th><th className="px-2 py-2">Line</th><th className="px-2 py-2">Odds</th><th className="px-3 py-2 text-right">Value (EV)</th></tr></thead>
      <tbody>{quotes.map((q) => <tr key={q.key} className="border-t border-line/70">
        <td className="px-3 py-1.5 text-white">{q.name}{q.decimal === bestOdds && <span className="ml-1.5 rounded-sm bg-lime/10 px-1 text-[8px] font-bold text-lime">BEST ODDS</span>}{bestValue !== null && q.ev === bestValue && q.decimal !== bestOdds && <span className="ml-1.5 rounded-sm bg-sky-400/10 px-1 text-[8px] font-bold text-sky-300">BEST VALUE</span>}</td>
        <td className="px-2 py-1.5 text-muted">{q.point === null ? "—" : q.point > 0 ? `+${q.point}` : q.point}{!q.atLine && <span className="ml-1 text-[9px] text-amber-300" title="Different number from the main line">alt</span>}</td>
        <td className="px-2 py-1.5 font-semibold text-white">{americanText(q.american)}</td>
        <td className={`px-3 py-1.5 text-right font-semibold ${q.ev === null ? "text-muted" : q.ev > 0 ? "text-lime" : "text-rose-400"}`}>{q.ev === null ? "—" : signedPct(q.ev)}</td>
      </tr>)}</tbody>
    </table>
    {retired?.length ? <p className="border-t border-line px-3 py-1.5 text-[9px] text-muted">{retired.join(" ")}</p> : null}
  </div>;
}
