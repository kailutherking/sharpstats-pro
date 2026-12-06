import { useRefreshInterval } from "../lib/autoRefresh";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Clock3, Info, RefreshCw } from "lucide-react";
import { api } from "../lib/api";
import type { GamesOfDayResponse, LeagueGamesOfDay } from "../lib/gotdTypes";
import { BestBetCard } from "../components/gotd/BestBetCard";
import { BestPropCard } from "../components/gotd/BestPropCard";
import { GameOfDayCard } from "../components/gotd/GameOfDayCard";
import { QueryError } from "../components/QueryError";
import { LoadingBlock } from "../components/stats/StatsUi";

export const NO_PICKS = "No qualifying Games of the Day available.";
const REFRESH_MS = 15 * 60_000;
const slateText = (date: string | null) => date ? new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }) : "";

export function useGamesOfDay(preview = false) {
  return useQuery<GamesOfDayResponse>({ queryKey: ["games-of-the-day", preview ? "preview" : "full"], queryFn: () => api.gamesOfDay({ preview }), refetchInterval: useRefreshInterval(REFRESH_MS), staleTime: 60_000 });
}

function emptyReason(data: LeagueGamesOfDay): string {
  if (data.status === "unavailable") { return "The data sources didn’t respond. Select Refresh to try again."; }
  if (data.status === "no_games") { return data.oddsSource ? "No games with posted odds in the next few days. Check another league." : "Sportsbook odds for this league haven’t loaded. Check another league or refresh."; }
  if (data.gamesEvaluated === 0) { return "Season stats are missing for today’s teams. Check another league or refresh."; }
  return new Intl.PluralRules("en").select(data.gamesEvaluated) === "one"
    ? "The model checked one game and found no qualifying bet at current odds."
    : `The model checked ${data.gamesEvaluated} games and found no qualifying bets at current odds.`;
}

function LeagueSection({ data, retired }: { data: LeagueGamesOfDay; retired: Array<string> }) {
  const [showInputs, setShowInputs] = useState(false);
  const bets = data.bestBets;
  const hasContent = data.gameOfDay || Object.values(bets).some(Boolean);
  return <section aria-labelledby={`gotd-${data.league}`} className="mb-6">
    <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
      <div><h3 id={`gotd-${data.league}`} className="font-display text-lg font-extrabold">{data.label}</h3><p className="text-[11px] text-muted">{data.slateDate ? <><CalendarDays size={11} className="mr-1 inline" />Slate: {slateText(data.slateDate)}</> : "No upcoming slate"}{data.oddsUpdatedAt ? ` · odds updated ${new Date(data.oddsUpdatedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}` : ""}</p></div>
      <button type="button" onClick={() => setShowInputs(!showInputs)} aria-expanded={showInputs} className="flex items-center gap-1 text-[11px] text-muted hover:text-foreground"><Info size={12} />Model inputs</button>
    </div>
    {showInputs && <div className="mb-3 grid gap-3 rounded-xl border border-line bg-panel p-3 text-[11px] sm:grid-cols-2">
      <div><p className="font-semibold text-foreground">Evaluated</p><ul className="mt-1 space-y-0.5 text-muted">{data.inputs.used.map((item) => <li key={item}>✓ {item}</li>)}</ul></div>
      <div><p className="font-semibold text-foreground">Not available from current data sources</p><ul className="mt-1 space-y-0.5 text-muted">{data.inputs.unavailable.map((item) => <li key={item}>— {item}</li>)}</ul></div>
    </div>}
    {!hasContent ? <div className="rounded-2xl border border-dashed border-line bg-panel p-6 text-center"><p className="text-sm font-semibold text-foreground">{data.status === "unavailable" ? "League picks are unavailable" : data.message ?? NO_PICKS}</p><p className="mt-1 text-xs text-muted">{emptyReason(data)}</p></div> : <>
      {data.gameOfDay && <GameOfDayCard data={data} retired={retired} />}
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <BestBetCard title="Best overall bet" pick={bets.overall} empty="No bet qualifies at current prices." />
        <BestBetCard title="Best underdog" pick={bets.underdog} empty="No underdog moneyline qualifies at current odds." />
        <BestPropCard pick={bets.prop} note={data.propNote} />
        <BestBetCard title="Best total" pick={bets.total} empty="No total qualifies at current odds." />
        <BestBetCard title="Best same game parlay" pick={bets.sgp} empty="Needs a qualifying side and total in the Game of the Day." />
      </div>
    </>}
  </section>;
}

/** Research → Games of the Day: model picks for every league from real odds, stats and injuries. */
export function GamesOfDayPage() {
  const queryClient = useQueryClient();
  const query = useGamesOfDay();
  const [league, setLeague] = useState<string>("all");
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");
  async function refresh() {
    setRefreshing(true);
    setMessage("");
    try {
      const fresh = await api.gamesOfDay({ refresh: true });
      queryClient.setQueryData(["games-of-the-day", "full"], fresh);
      queryClient.setQueryData(["games-of-the-day", "preview"], fresh);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Couldn’t refresh Games of the Day. Try again."); }
    finally { setRefreshing(false); }
  }
  const data = query.data;
  const retired = (data?.sportsbooks ?? []).filter((book) => book.retired).map((book) => `${book.name}: ${book.retired}`);
  const leagues = (data?.leagues ?? []).filter((item) => league === "all" || item.league === league);
  return <section>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><p className="mb-2 text-[10px] font-bold tracking-[0.17em] text-accent">RESEARCH</p><h2 className="font-display text-2xl font-extrabold">Games of the Day</h2><p className="mt-1.5 max-w-2xl text-sm text-muted">The best game and best bets for each league, ranked from live sportsbook prices, team stats, injuries and line movement. Picks appear only when the data supports them.</p></div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 rounded-xl border border-line px-3 py-2.5 text-[11px] text-muted"><Clock3 size={13} className="text-accent" />Last updated: <span className="text-foreground">{data ? new Date(data.updatedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "—"}</span> · every {data?.refreshMinutes ?? 15} min</span>
        <button type="button" onClick={() => { if (!refreshing) { void refresh(); } }} aria-disabled={refreshing} aria-busy={refreshing} title="Rebuilds every league and loads player props for each Game of the Day" className="flex items-center gap-2 rounded-xl border border-line px-3 py-2.5 text-xs text-muted hover:text-foreground disabled:opacity-60"><RefreshCw size={14} className={refreshing ? "animate-spin text-accent" : ""} />{refreshing ? "Refreshing…" : "Refresh"}</button>
      </div>
    </div>
    <div className="mb-5 flex flex-wrap gap-1.5">{[{ value: "all", label: "All leagues" }, ...(data?.leagues ?? []).map((item) => ({ value: item.league, label: item.league === "ncaab" ? "NCAAB" : item.label }))].map((option) => <button key={option.value} type="button" onClick={() => setLeague(option.value)} aria-pressed={league === option.value} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${league === option.value ? "border-selection-edge bg-accent-subtle text-accent" : "border-line text-muted hover:text-foreground"}`}>{option.label}</button>)}</div>
    {message && <p role="alert" className="mb-4 rounded-xl border border-danger-border bg-danger-subtle px-4 py-3 text-xs text-danger">{message}</p>}
    {query.isLoading ? <LoadingBlock label="Analyzing today’s games. The first load can take a minute." />
      : query.isError && !data ? <QueryError message="Couldn’t load Games of the Day." onRetry={() => void query.refetch()} />
      : leagues.length ? leagues.map((item) => <LeagueSection key={item.league} data={item} retired={retired} />)
        : <p className="rounded-2xl border border-line bg-panel p-6 text-center text-sm text-muted">No leagues to show. Select Refresh to check for updates.</p>}
    <p className="mt-2 text-[10px] leading-relaxed text-muted">How it works: a team-strength model (scoring margin shrunk for small samples, last-10 form, home/away splits, rest, injury impact) is blended with the no-vig market price, which carries most of the weight because sportsbook lines already price in news. Expected value uses the best available price. Ratings: ★★★★★ Elite, ★★★★ Strong, ★★★ Solid, ★★ Lean, ★ Pass. Research only, not financial advice. Bets placed from here use your Research Bankroll.</p>
  </section>;
}
