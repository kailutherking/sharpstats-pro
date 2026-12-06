import { useEffect, useMemo, useState } from "react";
import type { ColumnMeta, TeamRow } from "../../lib/statsTypes";
import { formatStat } from "../../lib/statsFormat";
import { ScrollTable } from "../ScrollTable";
import { Avatar, CompareToggle, EmptyState, FavoriteButton, SortHeader, thClass } from "./StatsUi";

type SortKey = "name" | "winPct" | "offRank" | "defRank" | string;
const BASE_SORT_KEYS = new Set(["name", "winPct", "offRank", "defRank"]);
const DEFAULT_SORT = { key: "winPct", direction: "desc" } as const;

function sortValue(team: TeamRow, key: SortKey): number | string | null {
  if (key === "name") { return team.name; }
  if (key === "winPct") { return team.winPct; }
  if (key === "offRank") { return team.offRank; }
  if (key === "defRank") { return team.defRank; }
  return team.values[key] ?? null;
}

export function sortTeams(teams: Array<TeamRow>, key: SortKey, direction: "asc" | "desc"): Array<TeamRow> {
  return [...teams].sort((a, b) => {
    const left = sortValue(a, key);
    const right = sortValue(b, key);
    if (left === null) { return right === null ? 0 : 1; }
    if (right === null) { return -1; }
    if (typeof left === "string" || typeof right === "string") { return direction === "asc" ? String(left).localeCompare(String(right)) : String(right).localeCompare(String(left)); }
    return direction === "asc" ? left - right : right - left;
  });
}

export function TeamStatsTable({ teams, leagueTeamCount, columns, favorites, onFavorite, compare, onCompare, onTeam, onSorted }: {
  teams: Array<TeamRow>;
  leagueTeamCount: number;
  columns: Array<ColumnMeta>;
  favorites: Set<string>;
  onFavorite: (team: TeamRow) => void;
  compare: Array<string>;
  onCompare: (id: string) => void;
  onTeam: (id: string) => void;
  onSorted?: (rows: Array<TeamRow>) => void;
}) {
  const [preferredSort, setSort] = useState<{ key: SortKey; direction: "asc" | "desc" }>(DEFAULT_SORT);
  const sort = BASE_SORT_KEYS.has(preferredSort.key) || columns.some((column) => column.key === preferredSort.key) ? preferredSort : DEFAULT_SORT;
  const rows = useMemo(() => sortTeams(teams, sort.key, sort.direction), [teams, sort]);
  useEffect(() => { onSorted?.(rows); }, [rows, onSorted]);
  const toggle = (key: SortKey, preferred: "asc" | "desc") => setSort(sort.key === key ? { key, direction: sort.direction === "asc" ? "desc" : "asc" } : { key, direction: preferred });
  if (!teams.length) { return <EmptyState>No teams match the current search and filters.</EmptyState>; }
  return (
    <ScrollTable label="Team statistics">
      <table className="w-full min-w-[980px] text-left">
        <thead>
          <tr className={thClass}>
            <th className="w-16 px-4 py-3"><span className="sr-only">Favorite and compare</span></th>
            <SortHeader label="TEAM" active={sort.key === "name"} direction={sort.direction} onClick={() => toggle("name", "asc")} align="left" />
            <th className="px-3 py-3 text-right">RECORD</th>
            <th className="px-3 py-3 text-right">HOME</th>
            <th className="px-3 py-3 text-right">AWAY</th>
            <SortHeader label="WIN%" title="Win percentage" active={sort.key === "winPct"} direction={sort.direction} onClick={() => toggle("winPct", "desc")} />
            {columns.map((column) => (
              <SortHeader key={column.key} label={column.short} title={column.label} active={sort.key === column.key} direction={sort.direction} onClick={() => toggle(column.key, column.direction)} />
            ))}
            <SortHeader label="OFF RK" title="Offensive ranking" active={sort.key === "offRank"} direction={sort.direction} onClick={() => toggle("offRank", "asc")} />
            <SortHeader label="DEF RK" title="Defensive ranking" active={sort.key === "defRank"} direction={sort.direction} onClick={() => toggle("defRank", "asc")} />
          </tr>
        </thead>
        <tbody>
          {rows.map((team) => (
            <tr key={team.id} className="border-t border-line text-xs">
              <td className="px-4 py-2.5">
                <div className="flex items-center gap-1">
                  <FavoriteButton active={favorites.has(team.id)} onToggle={() => onFavorite(team)} label={team.name} />
                  <CompareToggle active={compare.includes(team.id)} onToggle={() => onCompare(team.id)} label={team.name} />
                </div>
              </td>
              <td className="px-3 py-2.5">
                <button type="button" onClick={() => onTeam(team.id)} className="flex min-h-7 items-center gap-2.5 rounded-sm text-left hover:text-accent">
                  <Avatar src={team.logo} name={team.name} size={26} square />
                  <span className="min-w-0 max-w-44 wrap-anywhere">
                    <span className="block font-medium">{team.name}</span>
                    <span className="mt-0.5 block text-[10px] text-muted">{team.division || team.conference}{team.streak ? ` · ${team.streak}` : ""}</span>
                  </span>
                </button>
              </td>
              <td className="px-3 py-2.5 text-right font-semibold text-foreground">{team.record}</td>
              <td className="px-3 py-2.5 text-right text-secondary">{team.home || "—"}</td>
              <td className="px-3 py-2.5 text-right text-secondary">{team.away || "—"}</td>
              <td className={`px-3 py-2.5 text-right tabular-nums ${sort.key === "winPct" ? "font-semibold text-accent" : "text-secondary"}`}>{formatStat(team.winPct, "rate3")}</td>
              {columns.map((column) => (
                <td key={column.key} className={`px-3 py-2.5 text-right tabular-nums ${sort.key === column.key ? "font-semibold text-accent" : "text-secondary"}`}>{formatStat(team.values[column.key], column.format)}</td>
              ))}
              <td className="px-3 py-2.5 text-right"><RankBadge rank={team.offRank} total={leagueTeamCount} /></td>
              <td className="px-3 py-2.5 text-right"><RankBadge rank={team.defRank} total={leagueTeamCount} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollTable>
  );
}

export function RankBadge({ rank, total }: { rank: number | null; total: number }) {
  if (rank === null) { return <span className="text-muted">—</span>; }
  const tier = rank <= Math.ceil(total / 3) ? "bg-accent-subtle text-accent" : rank > Math.floor(total * 2 / 3) ? "bg-danger-subtle text-danger" : "bg-surface-muted text-secondary";
  return <span className={`inline-block min-w-[30px] rounded-md px-1.5 py-0.5 text-center text-[10px] font-semibold tabular-nums ${tier}`}>{rank}</span>;
}
