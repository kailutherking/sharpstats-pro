import { Plus, Star } from "lucide-react";
import { useBetSlip } from "../../lib/betSlipStore";
import type { BetPick, Stars } from "../../lib/gotdTypes";

export const americanText = (value: number) => (value > 0 ? `+${value}` : String(value));
export const pctText = (value: number, digits = 1) => `${(value * 100).toFixed(digits)}%`;
export const signedPct = (value: number) => `${value >= 0 ? "+" : ""}${(value * 100).toFixed(1)}%`;
export const startText = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit", timeZoneName: "short" });

export function StarRating({ stars, label }: { stars: Stars; label: string }) {
  return <span className="inline-flex items-center gap-1" title={label}>
    {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={12} aria-hidden="true" className={n <= stars ? "fill-current text-accent" : "text-muted"} />)}
    <span className="sr-only">{stars} of 5 stars</span>
    <span className={`ms-1 text-xs font-bold uppercase tracking-wide ${stars >= 4 ? "text-accent" : stars === 3 ? "text-info" : "text-muted"}`}>{label}</span>
  </span>;
}

/** Adds a pick's legs to the simulated bet slip (two legs + Parlay mode for a same game parlay). */
export function AddToSlip({ pick, compact = false }: { pick: BetPick; compact?: boolean }) {
  const add = useBetSlip((state) => state.add);
  const setMode = useBetSlip((state) => state.setMode);
  if (!pick.legs.length) { return null; }
  const onClick = () => {
    for (const leg of pick.legs) { add({ key: leg.selectionId, kind: "market", sport: leg.sport, gameId: leg.gameId, selectionId: leg.selectionId, book: leg.book, american: leg.american, label: leg.label, event: leg.event, bookName: leg.bookName }); }
    if (pick.legs.length > 1) { setMode("parlay"); }
  };
  const actionLabel = pick.legs.length > 1 ? "Add parlay to slip" : "Add to slip";
  return <button type="button" onClick={onClick} aria-label={`${actionLabel}: ${pick.label}`} className={`inline-flex items-center gap-1.5 rounded-lg border text-xs font-bold ${compact ? "border-control px-2.5 py-1.5 text-foreground hover:bg-surface-hover" : "border-transparent bg-accent-solid px-3 py-2 text-on-accent hover:bg-accent-hover"}`}><Plus size={compact ? 12 : 14} />{actionLabel}</button>;
}

export function Stat({ label, value, tone = "text-foreground" }: { label: string; value: string; tone?: string }) {
  return <div className="rounded-lg border border-line bg-surface-inset px-3 py-2"><p className="text-xs uppercase tracking-wide text-muted">{label}</p><p className={`mt-0.5 text-sm font-bold tabular-nums ${tone}`}>{value}</p></div>;
}
