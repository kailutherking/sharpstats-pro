import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Flame, Minus, Repeat, Zap } from "lucide-react";
import type { BookInfo, Confidence, EvTier, RiskRating, SideSignals, SignalValidation } from "../../lib/oddsTypes";
import { bookShort, pct, TIER_LABELS } from "../../lib/oddsFormat";
import { EvDetails, ExplainButton, SteamButton } from "./SignalExplainer";
import type { EvExplain } from "./SignalExplainer";

export function bookName(books: Array<BookInfo> | undefined, key: string): string {
  return books?.find((book) => book.key === key)?.name ?? key;
}

export function BookTag({ book, books, compact = false }: { book: string; books?: Array<BookInfo>; compact?: boolean }) {
  const info = books?.find((item) => item.key === book);
  return (
    <span title={info?.name ?? book} className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold tracking-wide ${info?.kind === "dfs" ? "bg-info-subtle text-info" : info?.kind === "reference" ? "bg-warning-subtle text-warning" : "bg-surface-muted text-secondary"}`}>{bookShort(book)}</span>
      {!compact && <span className="text-secondary">{info?.name ?? book}</span>}
    </span>
  );
}

/** Direction of a market move from this side's perspective (positive = the market likes the side more). */
export function MoveIndicator({ value, points }: { value: number | null; points?: number | null }) {
  if (value === null || Math.abs(value) < 0.0025) {
    if (points) { return <span className="inline-flex items-center gap-0.5 text-[10px] text-warning">{points > 0 ? "+" : ""}{points} pts</span>; }
    return <span><Minus size={11} className="text-muted" aria-hidden="true" /><span className="sr-only">No movement</span></span>;
  }
  const up = value > 0;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[10px] font-semibold ${up ? "text-accent" : "text-danger"}`} title={`${up ? "Market moved toward" : "Market moved away from"} this side by ${pct(Math.abs(value))} implied`}>
      {up ? <ArrowUpRight size={11} aria-hidden="true" /> : <ArrowDownRight size={11} aria-hidden="true" />}<span className="sr-only">{up ? "Toward this side by " : "Away from this side by "}</span>{pct(Math.abs(value))}
    </span>
  );
}

/** Pass `explain` to make the Steam badge open its evidence (market, books, prices, timestamps, checks). */
export function SignalBadges({ signals, explain }: { signals: SideSignals; explain?: { title: string; subtitle?: string; validation?: SignalValidation | null; spread?: boolean } }) {
  if (!signals.steam && !signals.sharp && !signals.reverse) { return null; }
  return (
    <span className="inline-flex items-center gap-1">
      {signals.steam && (explain
        ? <SteamButton explain={{ ...explain, signals }} />
        : <span title="Steam move: several books moved this side within minutes" className="inline-flex items-center gap-0.5 rounded-md bg-caution-subtle px-1.5 py-0.5 text-[9px] font-bold text-caution"><Flame size={10} />STEAM</span>)}
      {signals.sharp && <span title="Sharp action: the sharp reference market moved this side" className="inline-flex items-center gap-0.5 rounded-md bg-special-subtle px-1.5 py-0.5 text-[9px] font-bold text-special"><Zap size={10} />SHARP</span>}
      {signals.reverse && <span title="Reverse line movement (estimated): the line moved toward the underdog or under, the side the public usually avoids" className="inline-flex items-center gap-0.5 rounded-md bg-info-subtle px-1.5 py-0.5 text-[9px] font-bold text-info"><Repeat size={10} />RLM</span>}
    </span>
  );
}

const TIER_STYLE: Record<EvTier, string> = {
  positive: "bg-accent-subtle text-accent",
  strong: "bg-positive-subtle text-positive",
  elite: "bg-accent-solid text-on-accent",
};

/** Pass `explain` to make the badge open the EV math and its validation checks. */
export function TierBadge({ tier, explain }: { tier: EvTier | null; explain?: EvExplain }) {
  if (!tier) { return null; }
  const className = `whitespace-nowrap rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${TIER_STYLE[tier]}`;
  if (!explain) { return <span className={className}>{TIER_LABELS[tier]}</span>; }
  return <ExplainButton label={`${TIER_LABELS[tier]}: show the EV calculation`} className={className} render={(close) => <EvDetails explain={explain} onClose={close} />}>{TIER_LABELS[tier]}</ExplainButton>;
}

export function RiskBadge({ risk }: { risk: RiskRating | null }) {
  if (!risk) { return <span className="text-muted">—</span>; }
  const style = risk === "low" ? "text-accent" : risk === "medium" ? "text-warning" : "text-danger";
  return <span className={`text-[10px] font-semibold uppercase ${style}`}>{risk}</span>;
}

export function ConfidenceBadge({ confidence }: { confidence: Confidence | null | undefined }) {
  if (!confidence) { return <span className="text-muted">—</span>; }
  const style = confidence.label === "high" ? "text-accent" : confidence.label === "medium" ? "text-warning" : "text-danger";
  return (
    <span title={confidence.reasons.join(" · ")} className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className="h-1.5 w-10 overflow-hidden rounded-full bg-surface-muted"><span className={`block h-full rounded-full ${confidence.label === "high" ? "bg-accent" : confidence.label === "medium" ? "bg-warning" : "bg-danger"}`} style={{ width: `${confidence.score}%` }} /></span>
      <span className={`text-[10px] font-semibold tabular-nums ${style}`}>{confidence.score}</span>
    </span>
  );
}

export function LiveDot({ live }: { live: boolean }) {
  if (!live) { return null; }
  return <span className="inline-flex items-center gap-1 rounded-md bg-live-subtle px-1.5 py-0.5 text-[9px] font-bold text-live"><span className="h-1.5 w-1.5 rounded-full bg-live" />LIVE</span>;
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "error"; children: ReactNode }) {
  const style = tone === "error" ? "border-danger-border bg-danger-subtle text-danger" : tone === "warn" ? "border-warning-border bg-warning-subtle text-warning" : "border-line bg-surface-inset text-muted";
  return <div className={`rounded-xl border px-4 py-3 text-xs leading-relaxed ${style}`}>{children}</div>;
}

export const tdClass = "px-3 py-3 align-middle";
export const numClass = "px-3 py-3 text-right align-middle tabular-nums";
