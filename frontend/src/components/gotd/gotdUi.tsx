import { Plus, Star } from "lucide-react";
import { useBetSlip } from "../../lib/betSlipStore";
import type { BetPick, Stars } from "../../lib/gotdTypes";
import type { OddsSport } from "../../lib/oddsTypes";

export const americanText = (value: number) => (value > 0 ? `+${value}` : String(value));
export const pctText = (value: number, digits = 1) => `${(value * 100).toFixed(digits)}%`;
export const signedPct = (value: number) => `${value >= 0 ? "+" : ""}${(value * 100).toFixed(1)}%`;
export const startText = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit", timeZoneName: "short" });

export function StarRating({ stars, label }: { stars: Stars; label: string }) {
  return <span className="inline-flex items-center gap-1" aria-label={`${stars} of 5 stars, ${label}`} title={label}>
    {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={12} className={n <= stars ? "fill-lime text-lime" : "text-[#3a454a]"} />)}
    <span className={`ml-1 text-[10px] font-bold uppercase tracking-wider ${stars >= 4 ? "text-lime" : stars === 3 ? "text-sky-300" : "text-muted"}`}>{label}</span>
  </span>;
}

/** Adds a pick's legs to the simulated bet slip (two legs + Parlay mode for a same game parlay). */
export function AddToSlip({ pick, compact = false }: { pick: BetPick; compact?: boolean }) {
  const add = useBetSlip((state) => state.add);
  const setMode = useBetSlip((state) => state.setMode);
  if (!pick.legs.length) return null;
  const onClick = () => {
    for (const leg of pick.legs) add({ key: leg.selectionId, kind: "market", sport: leg.sport as OddsSport, gameId: leg.gameId, selectionId: leg.selectionId, book: leg.book, american: leg.american, label: leg.label, event: leg.event, bookName: leg.bookName });
    if (pick.legs.length > 1) setMode("parlay");
  };
  return <button type="button" onClick={onClick} aria-label={`Add ${pick.label} to the bet slip`} className={`inline-flex items-center gap-1.5 rounded-lg bg-lime font-bold text-[#11170c] hover:bg-[#d4ff85] ${compact ? "px-2.5 py-1.5 text-[10px]" : "px-3 py-2 text-xs"}`}><Plus size={compact ? 12 : 14} />{pick.legs.length > 1 ? "Add parlay to slip" : "Add to slip"}</button>;
}

export function Stat({ label, value, tone = "text-white" }: { label: string; value: string; tone?: string }) {
  return <div className="rounded-lg border border-line bg-[#0e1416] px-3 py-2"><p className="text-[9px] uppercase tracking-wider text-muted">{label}</p><p className={`mt-0.5 text-sm font-bold ${tone}`}>{value}</p></div>;
}
