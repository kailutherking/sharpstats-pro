import type { ImpactLevel, ImpactTier, InjuryStatus } from "../../lib/injuryTypes";

const STATUS_STYLE: Record<InjuryStatus, string> = {
  Out: "bg-danger-subtle text-danger",
  "Injured Reserve": "bg-danger-subtle text-danger",
  Inactive: "bg-danger-subtle text-danger",
  Suspended: "bg-special-subtle text-special",
  Doubtful: "bg-caution-subtle text-caution",
  Questionable: "bg-warning-subtle text-warning",
  "Game Time Decision": "bg-warning-subtle text-warning",
  "Day-to-Day": "bg-info-subtle text-info",
  Probable: "bg-accent-subtle text-accent",
  Active: "bg-accent-subtle text-accent",
};

export function StatusPill({ status }: { status: InjuryStatus }) {
  return <span className={`whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-bold ${STATUS_STYLE[status]}`}>{status === "Active" ? "Returning" : status}</span>;
}

const TIER_STYLE: Record<ImpactTier, string> = {
  Elite: "bg-accent-solid text-on-accent", High: "bg-accent-subtle text-accent", Moderate: "bg-warning-subtle text-warning", Low: "bg-surface-muted text-secondary", Minimal: "bg-surface-muted text-muted",
};

export function TierBadge({ tier, score }: { tier: ImpactTier; score?: number }) {
  return <span className={`whitespace-nowrap rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${TIER_STYLE[tier]}`} title={score !== undefined ? `Importance ${score}/100` : undefined}>{tier}{score !== undefined ? ` · ${score}` : ""}</span>;
}

export const LEVEL_TONE: Record<ImpactLevel, string> = { "Very High": "text-accent", High: "text-accent", Moderate: "text-warning", Low: "text-secondary", None: "text-muted" };

export function shortDate(iso: string | null | undefined): string {
  if (!iso) { return "—"; }
  const date = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function updatedAgo(iso: string): string {
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (minutes < 60) { return `${Math.max(1, minutes)}m ago`; }
  const hours = Math.round(minutes / 60);
  if (hours < 48) { return `${hours}h ago`; }
  return shortDate(iso);
}

export const signed = (value: number) => (value > 0 ? `+${value}` : String(value));
