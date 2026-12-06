import { useMemo } from "react";
import { SearchCombobox } from "../SearchCombobox";
import type { PlayerRow, TeamRow } from "../../lib/statsTypes";
import { Avatar } from "./StatsUi";

export function matchesQuery(query: string, ...fields: Array<string | null | undefined>): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) { return true; }
  return fields.some((field) => field?.toLowerCase().includes(needle));
}

/** Searches players and teams in the selected league; picking a result opens its profile. */
export function StatsSearch({ value, onChange, players, teams, onPlayer, onTeam, loading, failed, onRetry }: {
  value: string;
  onChange: (value: string) => void;
  players: Array<PlayerRow>;
  teams: Array<TeamRow>;
  onPlayer: (id: string) => void;
  onTeam: (id: string) => void;
  loading: boolean;
  failed: boolean;
  onRetry?: () => void;
}) {
  const results = useMemo(() => {
    if (value.trim().length < 2) { return []; }
    const needle = value.trim().toLowerCase();
    const teamHits = teams
      .filter((team) => matchesQuery(value, team.name, team.abbr, team.shortName))
      .slice(0, 4)
      .map((team) => ({ kind: "team" as const, id: team.id, title: team.name, sub: `${team.record} · ${team.division || team.conference}`, image: team.logo }));
    const playerHits = players
      .filter((player) => matchesQuery(value, player.name, player.teamName, player.teamAbbr))
      .sort((a, b) => Number(!a.name.toLowerCase().startsWith(needle)) - Number(!b.name.toLowerCase().startsWith(needle)))
      .slice(0, 8)
      .map((player) => ({ kind: "player" as const, id: player.id, title: player.name, sub: `${player.teamAbbr || "FA"} · ${player.position}`, image: player.headshot }));
    return [...teamHits, ...playerHits];
  }, [players, teams, value]);


  const status = loading ? "Loading league statistics…" : failed ? "Could not load league statistics." : "No matching players or teams.";
  return <SearchCombobox
    value={value}
    onChange={onChange}
    label="Search players or teams"
    placeholder="Search players or teams…"
    className="sm:max-w-sm"
    status={status}
    onRetry={failed ? onRetry : undefined}
    options={results.map((result) => ({
      id: `${result.kind}-${result.id}`,
      result,
      title: result.title,
      detail: result.sub,
      kind: result.kind,
      image: <Avatar src={result.image} name={result.title} size={28} square={result.kind === "team"} />,
    }))}
    onSelect={(result) => {
      onChange("");
      if (result.kind === "player") { onPlayer(result.id); } else { onTeam(result.id); }
    }}
  />;
}
