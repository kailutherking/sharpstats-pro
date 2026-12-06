import { useRefreshInterval } from "../../lib/autoRefresh";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, GitCompare, RefreshCw, Star } from "lucide-react";
import { api } from "../../lib/api";
import type { League, TeamProfile, TeamRow } from "../../lib/statsTypes";
import { formatStat, formatUpdated, shortDate } from "../../lib/statsFormat";
import { ScrollTable } from "../ScrollTable";
import { BettingInsightsPanel } from "./BettingInsightsPanel";
import { TeamScoringChart } from "./StatsCharts";
import { Avatar, EmptyState, LoadingBlock, Panel, StatTile, thClass } from "./StatsUi";
import { RankBadge } from "./TeamStatsTable";

function leagueRank(teams: Array<TeamRow>, key: string, direction: "asc" | "desc", teamId: string): number | null {
  const ranked = teams.filter((team) => team.values[key] !== null && team.values[key] !== undefined)
    .sort((a, b) => direction === "asc" ? a.values[key]! - b.values[key]! : b.values[key]! - a.values[key]!);
  const index = ranked.findIndex((team) => team.id === teamId);
  return index === -1 ? null : index + 1;
}

export function TeamProfileView({ league, teamId, allTeams, isFavorite, onFavorite, inCompare, onCompare, onBack, onPlayer }: {
  league: League;
  teamId: string;
  allTeams: Array<TeamRow>;
  isFavorite: boolean;
  onFavorite: (profile: TeamProfile) => void;
  inCompare: boolean;
  onCompare: () => void;
  onBack: () => void;
  onPlayer: (id: string) => void;
}) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["stats-team", league, teamId], queryFn: () => api.statsTeam(league, teamId), refetchInterval: useRefreshInterval(15 * 60 * 1000), staleTime: 60 * 1000 });
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState("");
  const [gameLimit, setGameLimit] = useState(10);
  const profile = query.data;
  const back = <button type="button" onClick={onBack} className="mb-4 flex items-center gap-1.5 text-xs text-muted hover:text-foreground"><ArrowLeft size={14} className="rtl:-scale-x-100" />Back to stats</button>;

  async function refresh() {
    setRefreshing(true);
    setRefreshError("");
    try { queryClient.setQueryData(["stats-team", league, teamId], await api.statsTeam(league, teamId, true)); }
    catch (error) { setRefreshError(error instanceof Error ? error.message : "Could not refresh team stats."); }
    finally { setRefreshing(false); }
  }

  if (query.isLoading) { return <div>{back}<LoadingBlock label="Loading team profile…" /></div>; }
  if (!profile) {
    return <div>{back}<div role="alert" className="rounded-xl border border-danger-border bg-danger-subtle px-4 py-3 text-sm text-danger">{query.error instanceof Error ? query.error.message : "Team not found"} <button type="button" onClick={() => void query.refetch()} className="ml-2 underline">Retry</button></div></div>;
  }
  const { team } = profile;
  const chartData = [...profile.games].reverse().map((game) => ({ label: shortDate(game.date), pointsFor: game.pointsFor, pointsAgainst: game.pointsAgainst, opponent: `${game.home ? "vs" : "@"} ${game.opponentAbbr}` }));
  const total = allTeams.length || 1;
  return (
    <section>
      {back}
      <section className="overflow-hidden rounded-2xl border border-line bg-panel">
        <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
          <Avatar src={team.logo} name={team.name} size={84} square />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold tracking-[0.17em] text-accent">{team.conference.toUpperCase()}{team.division ? ` · ${team.division.toUpperCase()}` : ""}</p>
            <h2 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight wrap-anywhere sm:text-[30px]">{team.name}</h2>
            <p className="mt-1 text-sm text-muted">{team.record} · {formatStat(team.winPct, "rate3")} win%{team.streak ? ` · ${team.streak}` : ""}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onFavorite(profile)} aria-pressed={isFavorite} className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs ${isFavorite ? "border-selection-edge bg-accent-subtle text-accent" : "border-line text-muted hover:text-foreground"}`}><Star size={14} className={isFavorite ? "fill-current" : ""} />Favorite</button>
            <button type="button" onClick={onCompare} aria-pressed={inCompare} className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs ${inCompare ? "border-selection-edge bg-accent-subtle text-accent" : "border-line text-muted hover:text-foreground"}`}><GitCompare size={14} />Compare</button>
          </div>
        </div>
        <dl className="grid grid-cols-2 border-t border-line sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: "Record", value: team.record },
            { label: "Home", value: team.home || "—" },
            { label: "Away", value: team.away || "—" },
            { label: "Last 10", value: team.last10 || (profile.splits.find((split) => split.label === "Last 10")?.games ? profile.splits.find((split) => split.label === "Last 10")!.record : "—") },
            { label: "Offensive rank", value: team.offRank ? `#${team.offRank} of ${total}` : "—" },
            { label: "Defensive rank", value: team.defRank ? `#${team.defRank} of ${total}` : "—" },
          ].map((fact) => (
            <div key={fact.label} className="min-w-0 border-b border-r border-line px-5 py-3 wrap-anywhere lg:border-b-0">
              <dt className="text-[10px] uppercase tracking-wider text-muted">{fact.label}</dt>
              <dd className="mt-1 text-xs font-semibold text-foreground">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
        <span>Last updated {formatUpdated(profile.fetchedAt)}{profile.stale || query.isError ? " · showing saved stats" : ""}</span>
        <button type="button" onClick={() => { if (!refreshing) { void refresh(); } }} aria-disabled={refreshing} aria-busy={refreshing} className="flex min-h-6 items-center gap-1.5 font-semibold text-accent disabled:opacity-60"><RefreshCw size={13} className={refreshing ? "animate-spin" : ""} />{refreshing ? "Refreshing…" : "Refresh"}</button>
        <span role="status" className={refreshError ? "basis-full text-danger" : "sr-only"}>{refreshError && `${refreshError} Select Refresh to try again.`}</span>
      </div>

      <Panel title="Team metrics" subtitle={`${profile.season.displayName} regular season · rank among ${total} teams`} className="mt-4">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {profile.teamColumns.map((column) => {
            const rank = leagueRank(allTeams, column.key, column.direction, team.id);
            return <StatTile key={column.key} label={column.label} value={formatStat(team.values[column.key], column.format)} sub={rank ? <span className="flex items-center gap-1.5">League rank <RankBadge rank={rank} total={total} /></span> : undefined} />;
          })}
        </div>
        {profile.unavailableMetrics.length > 0 && <p className="mt-3 text-[10px] text-muted">{profile.unavailableMetrics.join(" and ")} {profile.unavailableMetrics.length > 1 ? "are" : "is"} not published by the connected provider, so {profile.unavailableMetrics.length > 1 ? "they are" : "it is"} not shown.</p>}
      </Panel>

      {profile.trends && (
        <Panel title="Betting records" subtitle={profile.trends.note}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ["Against the spread", profile.trends.ats.games ? profile.trends.ats.record : "—", "W-L-P"],
              ["Over / under", profile.trends.overUnder.games ? profile.trends.overUnder.record : "—", "O-U-P"],
              ["Last 5", profile.trends.last5.record, profile.trends.last5.form || "No games yet"],
              ["Last 10", profile.trends.last10.record, profile.trends.last10.form || "No games yet"],
              ["Strength of schedule", profile.trends.strengthOfSchedule.rank ? `#${profile.trends.strengthOfSchedule.rank}` : profile.trends.strengthOfSchedule.opponentWinPct === null ? "—" : `${(profile.trends.strengthOfSchedule.opponentWinPct * 100).toFixed(1)}%`, profile.trends.strengthOfSchedule.source],
            ].map(([label, value, note]) => (
              <div key={label} className="rounded-xl border border-line bg-surface-inset p-3">
                <p className="text-[10px] text-muted">{label}</p>
                <p className="mt-1.5 font-display text-lg font-bold tabular-nums">{value}</p>
                <p className="mt-1 text-xs leading-normal text-muted">{note}</p>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,0.9fr)]">
        <Panel title="Scoring trend" subtitle={`${profile.pointsLabel} scored and allowed, game by game`}>
          <TeamScoringChart data={chartData} pointsLabel={profile.pointsLabel} />
        </Panel>
        <BettingInsightsPanel insights={profile.insights} subtitle="Form, streaks, totals and home/road splits" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Splits" subtitle={`Record and ${profile.pointsLabel.toLowerCase()} per game`} flush>
          <ScrollTable label="Team splits">
            <table className="w-full min-w-[420px] text-left">
              <thead><tr className={thClass}><th className="px-5 py-3">SPLIT</th><th className="px-3 py-3 text-right">G</th><th className="px-3 py-3 text-right">RECORD</th><th className="px-3 py-3 text-right">FOR</th><th className="px-3 py-3 text-right">AGAINST</th><th className="px-5 py-3 text-right">MARGIN</th></tr></thead>
              <tbody>
                {profile.splits.map((split) => (
                  <tr key={split.label} className="border-t border-line text-xs">
                    <td className="px-5 py-2.5 font-medium text-foreground">{split.label}</td>
                    <td className="px-3 py-2.5 text-right text-muted">{split.games}</td>
                    <td className="px-3 py-2.5 text-right text-secondary">{split.games ? split.record : "—"}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-secondary">{formatStat(split.pointsFor, "dec1")}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-secondary">{formatStat(split.pointsAgainst, "dec1")}</td>
                    <td className="px-5 py-2.5 text-right tabular-nums">{split.pointsFor !== null && split.pointsAgainst !== null ? <span className={split.pointsFor >= split.pointsAgainst ? "text-accent" : "text-danger"}>{formatStat(split.pointsFor - split.pointsAgainst, "signed")}</span> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
        </Panel>
        <Panel title="Top players" subtitle="Team leaders by position group">
          {profile.topPlayers.length ? (
            <div className="space-y-4">
              {profile.topPlayers.map((group) => (
                <div key={group.group}>
                  <p className="mb-1.5 text-[10px] font-bold tracking-[0.14em] text-muted">{group.label.toUpperCase()} · {group.metric.short}</p>
                  {group.players.map((player) => (
                    <button key={player.id} type="button" onClick={() => onPlayer(player.id)} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-surface-hover">
                      <Avatar src={player.headshot} name={player.name} size={26} />
                      <span className="min-w-0 flex-1 text-foreground wrap-anywhere">{player.name}<span className="ms-1.5 text-[10px] text-muted">{player.position}</span></span>
                      <span className="shrink-0 font-semibold tabular-nums text-accent">{formatStat(player.value, group.metric.format)}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          ) : <EmptyState>No player stats available.</EmptyState>}
        </Panel>
      </div>

      <Panel title="Recent games" subtitle="Completed regular-season games" className="mt-4" flush action={profile.games.length > gameLimit ? <button type="button" onClick={() => setGameLimit(gameLimit + 10)} className="text-[11px] font-semibold text-accent">Show more</button> : undefined}>
        {profile.games.length ? (
          <ScrollTable label="Recent team games">
            <table className="w-full min-w-[420px] text-left">
              <thead><tr className={thClass}><th className="px-5 py-3">DATE</th><th className="px-3 py-3">OPPONENT</th><th className="px-3 py-3">RESULT</th><th className="px-3 py-3 text-right">SCORE</th><th className="px-5 py-3 text-right">TOTAL</th></tr></thead>
              <tbody>
                {profile.games.slice(0, gameLimit).map((game) => (
                  <tr key={game.eventId} className="border-t border-line text-xs">
                    <td className="px-5 py-2.5 text-muted">{shortDate(game.date)}</td>
                    <td className="px-3 py-2.5"><span className="flex items-center gap-2"><span className="text-muted">{game.home ? "vs" : "@"}</span><Avatar src={game.opponentLogo} name={game.opponentAbbr} size={20} square />{game.opponentAbbr}</span></td>
                    <td className={`px-3 py-2.5 font-semibold ${game.result === "W" ? "text-accent" : game.result === "L" ? "text-danger" : "text-muted"}`}>{game.result}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-foreground">{game.pointsFor}-{game.pointsAgainst}</td>
                    <td className="px-5 py-2.5 text-right tabular-nums text-muted">{game.pointsFor + game.pointsAgainst}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
        ) : <EmptyState>No completed games yet this season.</EmptyState>}
      </Panel>
    </section>
  );
}
