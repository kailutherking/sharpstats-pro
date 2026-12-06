import type { League } from "../../lib/statsTypes";
import type { LiveGame, LiveStatus } from "../../lib/liveTypes";
import { inProgress } from "../../lib/liveTypes";

export const SPREAD_LABEL: Record<League, string> = { nba: "Spread", nfl: "Spread", mlb: "Run line", nhl: "Puck line", ncaab: "Spread" };

export function StatusBadge({ game }: { game: Pick<LiveGame, "status" | "statusLabel" | "clock" | "periodLabel" | "startTime"> }) {
  if (game.status === "pregame") {
    const start = new Date(game.startTime);
    return <span className="rounded-md bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-secondary">{start.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</span>;
  }
  if (game.status === "final" || game.status === "postponed") { return <span className="rounded-md bg-surface-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-secondary">{game.statusLabel}</span>; }
  const breakTime = game.status === "halftime" || game.status === "end_period";
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-bold ${breakTime ? "bg-warning-subtle text-warning" : "bg-live-subtle text-live"}`}>
        {!breakTime && <span className="h-1.5 w-1.5 rounded-full bg-live" />}{breakTime ? game.statusLabel.toUpperCase() : "LIVE"}
      </span>
      {!breakTime && <span className="text-[11px] font-semibold tabular-nums text-foreground">{[game.periodLabel, game.clock].filter(Boolean).join(" · ")}</span>}
    </span>
  );
}

/** Home/away win probability bar. */
export function WinBar({ game }: { game: LiveGame }) {
  if (!game.winProbability) { return null; }
  const away = Math.round(game.winProbability.away * 100);
  const home = 100 - away;
  return (
    <div>
      <div className="mb-1 flex justify-between text-[10px] text-muted">
        <span><span className="font-semibold text-foreground">{away}%</span> {game.away.abbr}</span>
        <span className="text-[9px] uppercase tracking-wider">Win prob · {game.winProbability.source}</span>
        <span>{game.home.abbr} <span className="font-semibold text-foreground">{home}%</span></span>
      </div>
      <div className="flex h-1.5 overflow-hidden rounded-full bg-surface-muted">
        <span className="h-full bg-info" style={{ width: `${away}%` }} />
        <span className="h-full bg-accent" style={{ width: `${home}%` }} />
      </div>
    </div>
  );
}

/** Baseball diamond with occupied bases highlighted. */
export function Diamond({ first, second, third, size = 34 }: { first: boolean; second: boolean; third: boolean; size?: number }) {
  const base = (on: boolean) => (on ? "var(--color-accent)" : "var(--color-surface-muted)");
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label={`Runners: ${[first && "1st", second && "2nd", third && "3rd"].filter(Boolean).join(", ") || "bases empty"}`}>
      <rect x="15" y="3" width="10" height="10" transform="rotate(45 20 8)" fill={base(second)} stroke="var(--color-graphic-outline)" />
      <rect x="27" y="15" width="10" height="10" transform="rotate(45 32 20)" fill={base(first)} stroke="var(--color-graphic-outline)" />
      <rect x="3" y="15" width="10" height="10" transform="rotate(45 8 20)" fill={base(third)} stroke="var(--color-graphic-outline)" />
      {first && <circle cx="32" cy="20" r="2" fill="var(--color-panel)" />}
      {second && <circle cx="20" cy="8" r="2" fill="var(--color-panel)" />}
      {third && <circle cx="8" cy="20" r="2" fill="var(--color-panel)" />}
    </svg>
  );
}

export function CountDots({ label, value, max, tone = "lime" }: { label: string; value: number | null; max: number; tone?: "lime" | "rose" | "amber" }) {
  const color = tone === "rose" ? "bg-danger" : tone === "amber" ? "bg-warning" : "bg-accent";
  return (
    <span className="inline-flex items-center gap-1 text-[10px] text-muted" title={`${label}: ${value ?? "—"}`}>
      {label} <span className="tabular-nums text-foreground">{value ?? "—"}</span>
      {Array.from({ length: max }, (_, index) => <span aria-hidden="true" key={index} className={`size-1.5 rounded-full ${value !== null && index < value ? color : "border border-control"}`} />)}
    </span>
  );
}

export const isLive = (status: LiveStatus) => inProgress(status);
