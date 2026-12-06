import { useUpdatesPaused } from "../lib/autoRefresh";
import { ScrollTable } from "../components/ScrollTable";
import { QueryError } from "../components/QueryError";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Area, AreaChart, ReferenceLine, ResponsiveContainer, Tooltip, YAxis } from "recharts";
import { api } from "../lib/api";
import type { League } from "../lib/statsTypes";
import type { BoxGroup, LiveGame, LiveGameDetail, LiveGamesResponse } from "../lib/liveTypes";
import { inProgress } from "../lib/liveTypes";
import { Avatar, EmptyState, LoadingBlock, Panel, Segmented, thClass } from "../components/stats/StatsUi";
import { Notice } from "../components/odds/OddsUi";
import { GameTrackerHeader } from "../components/live/GameTrackerHeader";
import type { GameFilter } from "../components/live/GameTrackerHeader";
import { LineCells, LiveGameCard, SituationStrip } from "../components/live/LiveGameCard";
import { LiveOddsPanel } from "../components/live/LiveOddsPanel";
import { LivePlayerTracker } from "../components/live/LivePlayerTracker";
import { StatusBadge, WinBar } from "../components/live/liveUi";
import { LiveGameChat, PlayReactions } from "../components/live/LiveGameChat";
import { useNavStore } from "../lib/navStore";
import { LeagueSelector } from "../components/stats/LeagueSelector";

const REFRESH_MS = 15_000;
const PERIOD_NAMES: Record<League, string> = { nba: "Q", nfl: "Q", mlb: "", nhl: "P", ncaab: "H" };

function Linescore({ game }: { game: LiveGame }) {
  const periods = Math.max(game.away.linescores.length, game.home.linescores.length);
  if (!periods) { return null; }
  const regulation = game.league === "mlb" ? 9 : game.league === "nhl" ? 3 : game.league === "ncaab" ? 2 : 4;
  const label = (index: number) => (game.league === "mlb" ? String(index + 1) : index < regulation ? `${PERIOD_NAMES[game.league]}${index + 1}` : index === regulation ? "OT" : `${index - regulation + 1}OT`);
  return (
    <ScrollTable label="Scoring by period">
      <table className="w-full min-w-[320px] text-xs tabular-nums">
        <thead><tr className={thClass}><th className="px-2 py-1.5 text-left">TEAM</th>{Array.from({ length: periods }, (_, index) => <th key={index} className="px-2 py-1.5 text-center">{label(index)}</th>)}<th className="px-2 py-1.5 text-center text-accent">T</th></tr></thead>
        <tbody>
          {[game.away, game.home].map((team) => (
            <tr key={team.id} className="border-t border-line/60">
              <td className="px-2 py-1.5 font-semibold text-foreground">{team.abbr}</td>
              {Array.from({ length: periods }, (_, index) => <td key={index} className="px-2 py-1.5 text-center text-secondary">{team.linescores[index] ?? "—"}</td>)}
              <td className="px-2 py-1.5 text-center font-bold text-foreground">{team.score ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollTable>
  );
}

function Scoreboard({ game }: { game: LiveGame }) {
  const pregame = game.status === "pregame";
  return (
    <div className="rounded-2xl border border-line bg-panel p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <StatusBadge game={game} />
        <span className="text-[11px] text-muted">{[game.venue, game.broadcast].filter(Boolean).join(" · ")}</span>
      </div>
      <div className={`grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-x-3 gap-y-2 ${pregame ? "grid-rows-[auto_auto]" : "grid-rows-[auto_auto_auto]"}`}>
        {[game.away, null, game.home].map((team) => team === null ? (
          <div key="vs" className="row-span-full grid grid-rows-subgrid items-center">
            <span className={`text-xs text-muted ${pregame ? "row-start-2" : "row-start-3"}`} aria-hidden="true">{pregame ? "vs" : "–"}</span>
          </div>
        ) : (
          <div key={team.id} className="row-span-full grid min-w-0 grid-rows-subgrid justify-items-center text-center">
            <Avatar src={team.logo} name={team.abbr} size={44} square />
            <div className="min-w-0">
              <p className="wrap-anywhere text-sm font-semibold text-foreground">{team.name}</p>
              <p className="text-[10px] text-muted">{team.record ?? ""}</p>
              {game.situation.possessionTeamId === team.id && inProgress(game.status) && <p className="text-[10px] font-medium text-accent">Possession</p>}
            </div>
            {!pregame && <span className="font-display text-3xl font-extrabold tabular-nums text-foreground">{team.score ?? "—"}</span>}
          </div>
        ))}
      </div>
      <div className="mt-4 space-y-3">
        <SituationStrip game={game} league={game.league} />
        {game.situation.penalties.length > 0 && <ul className="space-y-0.5 text-[10px] text-warning">{game.situation.penalties.map((text) => <li key={text}>{text}</li>)}</ul>}
        {inProgress(game.status) && game.situation.lastPlay && <p className="rounded-lg bg-surface-inset px-3 py-2 text-[11px] text-secondary"><span className="mr-1.5 text-[9px] font-bold tracking-wider text-accent">LAST PLAY</span>{game.situation.lastPlay}</p>}
        <Linescore game={game} />
        <WinBar game={game} />
        <LineCells game={game} league={game.league} />
      </div>
    </div>
  );
}

function WinProbabilityChart({ points, game }: { points: Array<{ home: number }>; game: LiveGame }) {
  if (points.length < 2) {
    if (game.league === "nhl") { return <EmptyState>ESPN doesn’t provide an in-game win probability chart for NHL games.</EmptyState>; }
    return <EmptyState>{game.status === "pregame" ? "The win probability chart starts once the game is underway." : "Win probability history is unavailable for this game."}</EmptyState>;
  }
  const data = points.map((point, index) => ({ index, home: Math.round(point.home * 1000) / 10 }));
  return (
    <div className="h-[170px]">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart accessibilityLayer title="Win probability by game update" desc="Use the left and right arrow keys to read each update." data={data} margin={{ top: 6, right: 6, left: -22, bottom: 0 }}>
          <defs><linearGradient id="wp" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="var(--color-chart-primary)" stopOpacity={0.35} /><stop offset="100%" stopColor="var(--color-chart-primary)" stopOpacity={0} /></linearGradient></defs>
          <YAxis domain={[0, 100]} ticks={[0, 50, 100]} axisLine={false} tickLine={false} tick={{ fill: "var(--color-muted)", fontSize: 10 }} />
          <ReferenceLine y={50} stroke="var(--color-chart-reference)" strokeDasharray="4 4" />
          <Tooltip isAnimationActive={false} contentStyle={{ background: "var(--color-panel)", border: "1px solid var(--color-line)", borderRadius: 12, color: "var(--color-foreground)", fontSize: 12 }} formatter={(value: number) => [`${value}% ${game.home.abbr} · ${(100 - value).toFixed(1)}% ${game.away.abbr}`, "Win probability"]} labelFormatter={() => ""} />
          <Area type="monotone" dataKey="home" stroke="var(--color-chart-primary)" strokeWidth={2} fill="url(#wp)" isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function BoxTable({ group, onPlayer }: { group: BoxGroup; onPlayer: (id: string) => void }) {
  return (
    <ScrollTable label={group.label}>
      <table className="w-full min-w-[560px] text-xs tabular-nums">
        <thead><tr className={`${thClass} border-b border-line`}><th className="px-3 py-2 text-left">{group.label.toUpperCase()}</th>{group.labels.map((label) => <th key={label} className="px-2 py-2 text-right">{label}</th>)}</tr></thead>
        <tbody>
          {group.players.map((player) => (
            <tr key={player.id} className="border-b border-line/50 last:border-0 hover:bg-surface-hover">
              <td className="px-3 py-1.5">
                <button type="button" onClick={() => onPlayer(player.id)} className="flex items-center gap-2 text-left hover:text-accent" title="Track live props">
                  <span className={`font-medium ${player.starter ? "text-foreground" : "text-secondary"}`}>{player.shortName || player.name}</span>
                  <span className="text-[10px] text-muted">{player.position}</span>
                </button>
              </td>
              {player.didNotPlay ? <td colSpan={group.labels.length} className="px-2 py-1.5 text-right text-[10px] text-muted">Did not play</td> : group.labels.map((label) => <td key={label} className="px-2 py-1.5 text-right text-secondary">{player.display[label] || "—"}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollTable>
  );
}

const MAIN_GROUPS = new Set(["players", "passing", "rushing", "receiving", "defensive", "batting", "pitching", "forwards", "defenses", "skaters", "goalies"]);

function GameDetailView({ league, gameId, onBack }: { league: League; gameId: string; onBack: () => void }) {
  const queryClient = useQueryClient();
  const [side, setSide] = useState<"away" | "home">("away");
  const [player, setPlayer] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMarkets, setLoadingMarkets] = useState(false);
  const [message, setMessage] = useState("");
  const key = ["live-game", league, gameId];
  const updatesPaused = useUpdatesPaused();
  const detail = useQuery({
    queryKey: key,
    queryFn: () => api.liveGame(league, gameId),
    refetchInterval: (state) => (updatesPaused || state.state.data?.game.status === "final" ? false : (state.state.data?.refreshSeconds ?? REFRESH_MS / 1000) * 1000),
  });
  const data = detail.data;
  async function refresh() {
    setRefreshing(true);
    setMessage("");
    try { queryClient.setQueryData<LiveGameDetail>(key, await api.liveGame(league, gameId, true)); } catch (error) { setMessage(error instanceof Error ? error.message : "Couldn’t refresh the game. Try again."); } finally { setRefreshing(false); }
  }
  async function loadMarkets() {
    if (!data?.odds.oddsGameId) { return; }
    setLoadingMarkets(true);
    setMessage("");
    try {
      await api.oddsGame(league, data.odds.oddsGameId, true);
      await detail.refetch({ throwOnError: true });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Couldn’t load more markets for this game. Try again.");
    } finally {
      setLoadingMarkets(false);
    }
  }
  if (detail.isPending) { return <LoadingBlock label="Loading game…" />; }
  if (!data) { return <div className="space-y-3"><button type="button" onClick={onBack} className="min-h-8 text-sm text-muted underline">Back to games</button><QueryError message="Couldn’t load this game." onRetry={() => void detail.refetch()} /></div>; }
  const game = data.game;
  const teamBox = data.box.find((team) => team.teamId === (side === "away" ? game.away.id : game.home.id));
  const groups = teamBox?.groups.filter((group) => MAIN_GROUPS.has(group.key)) ?? [];
  const teamName = (id: string) => (id === game.home.id ? game.home.abbr : game.away.abbr);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="flex items-center gap-1.5 text-xs text-muted hover:text-foreground"><ArrowLeft size={14} className="rtl:-scale-x-100" />All games</button>
        <GameTrackerHeaderInline fetchedAt={data.fetchedAt} refreshing={refreshing} onRefresh={() => void refresh()} final={game.status === "final"} updatesPaused={updatesPaused} refreshSeconds={data.refreshSeconds} />
      </div>
      {message && <Notice>{message}</Notice>}
      {(data.stale || detail.isError) && <Notice tone="warn">Couldn’t refresh this game. Showing the last saved update.</Notice>}
      <Scoreboard game={game} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Win probability" subtitle={game.winProbability ? `${game.home.abbr} ${(game.winProbability.home * 100).toFixed(1)}% · ${game.winProbability.source}` : "Not available"}>
          <WinProbabilityChart points={data.winProbability} game={game} />
        </Panel>
        <Panel title="Player leaders" subtitle="Select a player to open their tracker">
          {data.leaders.length ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {data.leaders.map((leader) => (
                <button key={`${leader.teamId}-${leader.category}`} type="button" onClick={() => setPlayer(leader.playerId)} className="flex items-center gap-2.5 rounded-xl border border-line bg-surface-inset p-2.5 text-left hover:border-accent-border">
                  <Avatar src={leader.headshot} name={leader.name} size={32} />
                  <div className="min-w-0"><p className="text-[9px] uppercase tracking-wider text-muted">{teamName(leader.teamId)} · {leader.label}</p><p className="truncate text-xs font-semibold text-foreground">{leader.name}</p><p className="truncate text-[10px] text-secondary">{leader.value}</p></div>
                </button>
              ))}
            </div>
          ) : <EmptyState>{game.status === "pregame" ? "Leaders appear once the game starts." : "No player leaders are available for this game."}</EmptyState>}
        </Panel>
      </div>
      {data.teamStats.length > 0 && (
        <Panel title="Live team stats" flush>
          <table className="w-full text-xs tabular-nums">
            <thead><tr className={`${thClass} border-b border-line`}><th className="px-4 py-2 text-right">{game.away.abbr}</th><th className="px-4 py-2 text-center">STAT</th><th className="px-4 py-2 text-left">{game.home.abbr}</th></tr></thead>
            <tbody>{data.teamStats.map((line) => <tr key={line.key} className="border-b border-line/50 last:border-0"><td className="px-4 py-1.5 text-right font-semibold text-foreground">{line.away}</td><td className="px-4 py-1.5 text-center text-[11px] text-muted">{line.label}</td><td className="px-4 py-1.5 text-left font-semibold text-foreground">{line.home}</td></tr>)}</tbody>
          </table>
        </Panel>
      )}
      <Panel title="Box score" subtitle="Select a player for projections and prop tracking" action={<Segmented label="Team" value={side} onChange={setSide} options={[{ value: "away", label: game.away.abbr }, { value: "home", label: game.home.abbr }]} />} flush>
        {groups.length ? groups.map((group) => <div key={group.key} className="border-b border-line last:border-0"><BoxTable group={group} onPlayer={setPlayer} /></div>) : <EmptyState>{game.status === "pregame" ? "The box score fills in once the game starts." : "The box score is unavailable for this team."}</EmptyState>}
      </Panel>
      <LiveGameChat league={league} gameId={gameId} live={inProgress(game.status)} />
      <LiveOddsPanel odds={data.odds} game={game} league={league} onLoadMarkets={() => void loadMarkets()} loadingMarkets={loadingMarkets} />
      {data.plays.length > 0 && (
        <Panel title="Recent plays">
          <ul className="space-y-1.5">{data.plays.map((play) => <li key={play.id} className={`flex gap-3 text-[11px] ${play.scoring ? "text-foreground" : "text-secondary"}`}><span className="w-16 shrink-0 tabular-nums text-muted">{play.period ? `${game.league === "mlb" ? "Inn" : game.league === "nhl" ? "P" : "Q"}${play.period}` : ""} {play.clock ?? ""}</span><span>{play.scoring && <span className="mr-1 text-accent">●</span>}{play.text}{play.id && <PlayReactions league={league} gameId={gameId} playId={play.id} />}</span></li>)}</ul>
        </Panel>
      )}
      <p className="text-xs text-muted">Source: {data.source}. Informational only.</p>
      {player && <LivePlayerTracker league={league} gameId={gameId} playerId={player} onClose={() => setPlayer(null)} />}
    </div>
  );
}

function GameTrackerHeaderInline({ fetchedAt, refreshing, onRefresh, final, updatesPaused, refreshSeconds }: {
  fetchedAt: string; refreshing: boolean; onRefresh: () => void; final: boolean; updatesPaused: boolean; refreshSeconds: number;
}) {
  const status = final ? "Game final" : updatesPaused ? "Auto-refresh paused" : `Auto-refresh every ${refreshSeconds}s`;
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
      <span className="rounded-xl border border-line px-3 py-2">{status}</span>
      <span className="rounded-xl border border-line px-3 py-2">Last updated: <span className="text-foreground">{new Date(fetchedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", second: "2-digit" })}</span></span>
      <button type="button" onClick={() => { if (!refreshing) { onRefresh(); } }} aria-disabled={refreshing} aria-busy={refreshing} className="rounded-xl border border-line px-3 py-2 text-xs hover:text-foreground disabled:opacity-60">{refreshing ? "Refreshing…" : "Refresh"}</button>
    </div>
  );
}

/** Stats → Live Games: today's slate with live scores, situations, win probability and live lines. */
export function LiveGamesPage({ league }: { league: League }) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<GameFilter>("all");
  const [selected, setSelected] = useState<string | null>(null);
  const gameView = useRef<HTMLElement>(null);
  const openGame = useCallback((id: string) => {
    setSelected(id);
    requestAnimationFrame(() => gameView.current?.focus());
  }, []);
  const closeGame = () => {
    setSelected(null);
    requestAnimationFrame(() => {
      const region = gameView.current;
      const card = selected && region?.querySelector<HTMLButtonElement>(`[data-game-card="${CSS.escape(selected)}"]`);
      (card || region)?.focus();
    });
  };
  const liveTarget = useNavStore((state) => state.live);
  const consumeLive = useNavStore((state) => state.consumeLive);
  useEffect(() => {
    if (liveTarget && liveTarget.league === league) { openGame(liveTarget.gameId); consumeLive(); }
  }, [liveTarget, league, consumeLive, openGame]);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");
  const updatesPaused = useUpdatesPaused();
  const list = useQuery({
    queryKey: ["live-games", league],
    queryFn: () => api.liveGames(league),
    refetchInterval: (state) => updatesPaused ? false : (state.state.data?.refreshSeconds ?? REFRESH_MS / 1000) * 1000,
    placeholderData: (previous) => (previous?.league === league ? previous : undefined),
    enabled: !selected,
  });
  const data = list.data?.league === league ? list.data : undefined;
  const games = useMemo(() => (data?.games ?? []).filter((game) => filter === "all" || (filter === "live" ? inProgress(game.status) : game.status === filter)), [data, filter]);
  async function refresh() {
    setRefreshing(true);
    setMessage("");
    try { queryClient.setQueryData<LiveGamesResponse>(["live-games", league], await api.liveGames(league, true)); } catch (error) { setMessage(error instanceof Error ? error.message : "Couldn’t refresh the game list. Try again."); } finally { setRefreshing(false); }
  }
  if (selected) {
    return <section ref={gameView} tabIndex={-1} aria-label="Game detail"><GameDetailView key={`${league}-${selected}`} league={league} gameId={selected} onBack={closeGame} /></section>;
  }
  return (
    <section ref={gameView} tabIndex={-1} aria-label="Game list">
      <GameTrackerHeader counts={data?.counts} filter={filter} onFilter={setFilter} fetchedAt={data?.fetchedAt} refreshSeconds={data?.refreshSeconds ?? REFRESH_MS / 1000} updatesPaused={updatesPaused} refreshing={refreshing} onRefresh={() => void refresh()} oddsUpdatedAt={data?.oddsUpdatedAt} />
      {message && <div className="mb-4"><Notice>{message}</Notice></div>}
      {data?.notice && <div className="mb-4"><Notice tone="warn">{data.notice}</Notice></div>}
      {data && !data.notice && (data.stale || list.isError) && <div className="mb-4"><Notice tone="warn">Couldn’t refresh the game list. Showing the last saved update.</Notice></div>}
      {list.isLoading && !data ? <LoadingBlock label="Loading today's games…" /> : list.error && !data ? (
        <Notice tone="error">{list.error instanceof Error ? list.error.message : "Live games are unavailable."} <button type="button" onClick={() => void list.refetch()} className="ml-2 underline">Retry</button></Notice>
      ) : games.length ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{games.map((game) => <LiveGameCard key={game.id} game={game} league={league} onOpen={data?.notice ? undefined : () => openGame(game.id)} />)}</div>
      ) : (
        <div className="rounded-2xl border border-line bg-panel"><EmptyState><div>{filter === "live" ? "No games are live right now." : data?.games.length ? "No games match this filter." : "No games scheduled today for this league."}{data?.games.length && filter !== "all" ? <button type="button" onClick={() => setFilter("all")} className="mx-auto mt-2 block min-h-8 underline">Show all games</button> : null}</div></EmptyState></div>
      )}
      {data && <p className="mt-4 text-xs text-muted">Source: {data.source}. Win probability comes from ESPN&apos;s model, or the no-vig moneyline where ESPN doesn&apos;t publish one.</p>}
    </section>
  );
}

/** Research → Live games: today's games for every league, with the live game reward explained. */
export function LiveGamesScreen() {
  const liveTarget = useNavStore((state) => state.live);
  const [league, setLeague] = useState<League>(liveTarget?.league ?? "nba");
  // A notification deep link can arrive while this page is open: switch to its league (LiveGamesPage opens the game).
  useEffect(() => { if (liveTarget) { setLeague(liveTarget.league); } }, [liveTarget]);
  return (
    <section>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-[10px] font-bold tracking-[0.17em] text-accent">RESEARCH</p>
          <h2 className="font-display text-2xl font-extrabold">Live games</h2>
          <p className="mt-1.5 text-sm text-muted">Scores, win probability, live lines and player trackers. Reviewing one of today&apos;s games earns a $100 research credit, up to five games a day.</p>
        </div>
        <LeagueSelector value={league} onChange={setLeague} />
      </div>
      <LiveGamesPage league={league} />
    </section>
  );
}

