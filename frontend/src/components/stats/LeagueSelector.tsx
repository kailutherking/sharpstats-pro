import type { League } from "../../lib/statsTypes";

export const LEAGUE_OPTIONS: Array<{ value: League; label: string; sport: string }> = [
  { value: "nba", label: "NBA", sport: "Basketball" },
  { value: "nfl", label: "NFL", sport: "Football" },
  { value: "mlb", label: "MLB", sport: "Baseball" },
  { value: "nhl", label: "NHL", sport: "Hockey" },
  { value: "ncaab", label: "NCAAB", sport: "College basketball" },
];

export function LeagueSelector({ value, onChange }: { value: League; onChange: (league: League) => void }) {
  return (
    <div role="group" aria-label="League" className="flex flex-wrap gap-1 rounded-[calc(var(--radius-lg)+var(--spacing)*4+1px)] border border-line bg-surface-sunken p-1 sm:inline-flex">
      {LEAGUE_OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`flex-auto rounded-lg px-2 py-2 text-center sm:px-4 ${value === option.value ? "bg-accent-selected text-accent underline underline-offset-2" : "text-muted hover:bg-surface-hover hover:text-foreground"}`}
        >
          <span className={`block font-display text-sm tracking-tight whitespace-nowrap ${value === option.value ? "font-extrabold" : "font-semibold"}`}>{option.label}</span>
          <span className="hidden text-[9px] tracking-wider text-muted sm:block">{option.sport.toUpperCase()}</span>
        </button>
      ))}
    </div>
  );
}
