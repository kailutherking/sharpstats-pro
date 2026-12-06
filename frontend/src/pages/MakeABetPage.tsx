import { useRefreshInterval } from "../lib/autoRefresh";
import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryStatus } from "@tanstack/react-query";
import { ScrollTable } from "../components/ScrollTable";
import { QueryError } from "../components/QueryError";
import { AlertTriangle, Plus, ReceiptText, Search, Share2, X } from "lucide-react";
import { api } from "../lib/api";
import { useBetSlip } from "../lib/betSlipStore";
import { useNavStore } from "../lib/navStore";
import { american, startTime } from "../lib/oddsFormat";
import { feedState, limitedFeedNotice } from "../lib/oddsFeed";
import type { OddsGame, OddsSport, Selection } from "../lib/oddsTypes";
import { bestPrice, slipLegFor } from "../lib/slipLegs";
import type { Bet } from "../lib/types";
import { bookName } from "../components/odds/OddsUi";
import { SharePickModal } from "../components/social/SharePickModal";
import { SimWagers } from "../components/sim/SimWagers";
import { Segmented } from "../components/stats/StatsUi";
import { usd } from "../components/economy/Economy";

const SPORTS: Array<{ value: OddsSport; label: string }> = [
  { value: "nba", label: "NBA" }, { value: "nfl", label: "NFL" }, { value: "mlb", label: "MLB" }, { value: "nhl", label: "NHL" }, { value: "ncaab", label: "NCAAB" },
];
const MARKETS = [
  { type: "moneyline", label: "Moneyline" },
  { type: "spread", label: "Spread" },
  { type: "total", label: "Total" },
] as const;

/** Wager history row (all wagers are simulated and graded automatically). */
export function BetTable({ bets, shared, onShare, empty = "No bets placed yet." }: { bets: Array<Bet>; shared?: Record<string, number>; onShare?: (bet: Bet) => void; empty?: string }) {
  if (!bets.length) { return <p role="status" className="px-5 py-10 text-center text-sm text-muted">{empty}</p>; }
  return <ScrollTable label="Bet history"><table className="w-full min-w-[600px] text-start tabular-nums"><thead><tr className="text-[9px] font-semibold tracking-wider text-muted"><th className="px-5 py-3">MATCHUP</th><th className="px-3 py-3">ODDS</th><th className="px-3 py-3">STAKE</th><th className="px-3 py-3">RESULT</th><th className="px-5 py-3 text-right">P/L</th></tr></thead><tbody>
    {bets.map((bet) => <tr key={bet.id} className="border-t border-line/80 text-xs">
      <td className="px-5 py-3.5"><p className="font-medium text-foreground">{bet.team_player ? `${bet.team_player} · ` : ""}{bet.event}</p><p className="mt-1 text-[10px] text-muted">{bet.sport} · {bet.bet_type} · {bet.sportsbook}{shared?.[bet.id] ? <span id={`shared-bet-${bet.id}`} tabIndex={-1} className="ms-1.5 rounded-sm bg-accent-subtle px-1 py-0.5 text-xs font-semibold text-accent">Shared pick</span> : onShare && bet.result === "pending" ? <button type="button" onClick={() => onShare(bet)} className="ml-1.5 inline-flex items-center gap-0.5 rounded-sm border border-line px-1.5 py-0.5 text-[9px] font-semibold text-accent hover:bg-surface-hover"><Share2 size={9} />Share pick</button> : null}</p></td>
      <td className="px-3 py-3.5 text-secondary">{Number(bet.odds).toFixed(2)}</td>
      <td className="px-3 py-3.5 text-secondary">{usd(Number(bet.stake))}</td>
      <td className="px-3 py-3.5"><ResultBadge result={bet.cancelled ? "cancelled" : bet.result} /></td>
      <td className={`px-5 py-3.5 text-right font-semibold ${Number(bet.profit_loss) > 0 ? "text-accent" : Number(bet.profit_loss) < 0 ? "text-danger" : "text-muted"}`}>{bet.result === "pending" || bet.cancelled ? "—" : `${Number(bet.profit_loss) > 0 ? "+" : ""}${usd(Number(bet.profit_loss))}`}</td>
    </tr>)}
  </tbody></table></ScrollTable>;
}

function ResultBadge({ result }: { result: string }) {
  const color = result === "win" ? "bg-accent-subtle text-accent" : result === "loss" ? "bg-danger-subtle text-danger" : result === "push" || result === "cancelled" ? "bg-surface-muted text-secondary" : "bg-warning-subtle text-warning";
  return <span className={`rounded-md px-2 py-1 text-[9px] font-semibold capitalize ${color}`}>{result}</span>;
}

/** Game lines for one game: the best price per side, one tap to add to the slip. */
function GameMarkets({ game, selections, sport, books }: { game: OddsGame; selections: Array<Selection>; sport: OddsSport; books: Parameters<typeof bookName>[0] }) {
  const legs = useBetSlip((state) => state.legs);
  const add = useBetSlip((state) => state.add);
  const order = (selection: Selection) => selection.selection === game.awayTeam || selection.selection === "Over" ? 0 : 1;
  return <li className="grid gap-3 px-5 py-4 lg:grid-cols-[minmax(180px,1fr)_repeat(3,minmax(0,1fr))] lg:items-center">
    <div><p className="text-xs font-semibold text-foreground">{game.awayTeam}</p><p className="text-xs font-semibold text-foreground">{game.homeTeam}</p><p className="mt-1 text-[10px] text-muted">{game.status === "live" ? <span className="font-semibold text-live">LIVE</span> : startTime(game.commenceTime)}</p></div>
    {MARKETS.map((market) => {
      const sides = selections.filter((selection) => selection.type === market.type).sort((a, b) => order(a) - order(b)).slice(0, 2);
      return <div key={market.type}>
        <p className="mb-1 text-[9px] font-semibold uppercase tracking-wider text-muted lg:hidden">{market.label}</p>
        <div className="grid grid-cols-2 gap-1.5">{sides.length ? sides.map((selection) => {
          const price = bestPrice(selection);
          if (!price) { return <span key={selection.id} className="rounded-lg border border-line px-2 py-2 text-center text-[10px] text-muted">—</span>; }
          const onSlip = legs.some((leg) => leg.key === selection.id);
          const line = price.point === null ? "" : market.type === "spread" ? `${price.point > 0 ? "+" : ""}${price.point} ` : `${selection.selection === "Over" ? "O" : "U"} ${price.point} `;
          const who = market.type === "total" ? "" : (selection.selection === game.awayTeam ? game.awayAbbr : game.homeAbbr) ?? selection.selection.split(" ").at(-1);
          const visiblePrice = [who, line.trim(), american(price.american)].filter(Boolean).join(" ");
          return <button key={selection.id} type="button" onClick={() => add(slipLegFor(sport, selection, price, game.label, bookName(books, price.book)))} aria-pressed={onSlip}
            aria-label={`${visiblePrice}. Add ${selection.selection} ${market.label} to the bet slip`}
            className={`rounded-lg border px-2 py-1.5 text-center tabular-nums ${onSlip ? "border-selection-edge bg-accent-subtle" : "border-line bg-surface-sunken hover:border-accent-border"}`}>
            <span className="block truncate text-[10px] text-muted">{who ? `${who} ` : ""}{line}</span>
            <span className={`block text-xs font-bold ${onSlip ? "text-accent" : "text-foreground"}`}>{onSlip && <span aria-hidden="true" className="me-1">✓</span>}{american(price.american)}</span>
          </button>;
        }) : <span className="col-span-2 rounded-lg border border-line px-2 py-2 text-center text-[10px] text-muted">No line</span>}</div>
      </div>;
    })}
  </li>;
}

export function MakeABetPage({ bets, profilePublic, checkingProfile, onRetryProfile, betsStatus, onRetryBets, search, setSearch }: { bets: Array<Bet>; profilePublic?: boolean; checkingProfile: boolean; onRetryProfile: () => void; betsStatus: QueryStatus; onRetryBets: () => void; search: string; setSearch: (value: string) => void }) {
  const queryClient = useQueryClient();
  const historyHeading = useRef<HTMLHeadingElement>(null);
  const [sport, setSport] = useState<OddsSport>("nba");
  const [filter, setFilter] = useState("all");
  const [sharing, setSharing] = useState<Bet | null>(null);
  const [message, setMessage] = useState("");
  const setOpen = useBetSlip((state) => state.setOpen);
  const go = useNavStore((state) => state.go);
  const board = useQuery({
    queryKey: ["slip-board", sport],
    queryFn: () => api.oddsBoard({ sport, category: "game", context: "slip" }),
    refetchInterval: useRefreshInterval(60_000),
    placeholderData: (previous) => previous?.sport === sport ? previous : undefined,
  });
  const sharedQuery = useQuery({ queryKey: ["shared-bets"], queryFn: api.sharedBets });
  const data = board.data?.sport === sport ? board.data : undefined;
  const upcoming = useMemo(() => (data?.games ?? []).filter((game) => game.status !== "final"), [data]);
  const games = useMemo(() => upcoming
    .map((game) => ({ game, selections: (data?.selections ?? []).filter((selection) => selection.gameId === game.id && selection.category === "game" && selection.period === "game") }))
    .filter((row) => row.selections.some((selection) => bestPrice(selection))), [data, upcoming]);
  const leagueLabel = SPORTS.find((item) => item.value === sport)?.label ?? sport.toUpperCase();
  const feed = feedState(data?.status, leagueLabel, upcoming.length, games.length);
  const notice = limitedFeedNotice(data?.status);
  const visible = bets.filter((bet) => filter === "all" || (bet.result === filter && !bet.cancelled));

  return <section>
    {sharing && <SharePickModal bet={sharing} profilePublic={profilePublic} checkingProfile={checkingProfile} onRetryProfile={onRetryProfile} onClose={() => setSharing(null)} onShared={(postId, visibility) => {
      queryClient.setQueryData<typeof sharedQuery.data>(["shared-bets"], (current) => ({
        shared: { ...current?.shared, [sharing.id]: postId },
      }));
      setMessage(visibility === "private" ? "Pick saved. Only you can see it." : visibility === "followers" ? "Pick shared with followers." : "Pick shared to the community.");
      requestAnimationFrame(() => (document.getElementById(`shared-bet-${sharing.id}`) ?? historyHeading.current)?.focus());
    }} />}
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div><p className="mb-2 text-[10px] font-bold tracking-[0.17em] text-accent">WORKSPACE</p><h2 className="font-display text-2xl font-extrabold">Make A Bet</h2><p className="mt-1.5 text-sm text-muted">Back your research against real lines with your Research Bankroll. Bets are graded automatically from final scores and feed your analytics.</p></div>
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-2 rounded-xl bg-accent-solid px-4 py-2.5 text-xs font-bold text-on-accent"><Plus size={15} />Open bet slip</button>
    </div>

    <div className="mb-4 overflow-hidden rounded-2xl border border-line bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div><p className="text-sm font-semibold">Markets</p><p className="mt-1 text-[11px] text-muted">Best available price per side. Select a price to add it to your slip. To build a parlay, add at least two selections and switch the slip to Parlay.</p></div>
        <Segmented label="League" value={sport} onChange={setSport} options={SPORTS} />
      </div>
      <div className="flex flex-wrap gap-2 border-b border-line px-5 py-3 text-xs">
        <button type="button" onClick={() => go("Odds screen", { odds: { tab: "props", sport } })} className="rounded-lg border border-line px-3 py-1.5 text-muted hover:border-accent-border hover:text-foreground">Player props <span aria-hidden="true" className="inline-block rtl:-scale-x-100">→</span></button>
        <button type="button" onClick={() => go("Odds screen", { odds: { tab: "board", sport } })} className="rounded-lg border border-line px-3 py-1.5 text-muted hover:border-accent-border hover:text-foreground">Alternate & period lines <span aria-hidden="true" className="inline-block rtl:-scale-x-100">→</span></button>
        {sport === "ncaab" && <button type="button" onClick={() => go("Odds screen", { odds: { tab: "board", sport: "ncaab" } })} className="rounded-lg border border-line px-3 py-1.5 text-muted hover:border-accent-border hover:text-foreground">NCAA futures <span aria-hidden="true" className="inline-block rtl:-scale-x-100">→</span></button>}
      </div>
      {notice && games.length > 0 && <p className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-warning-subtle px-5 py-2.5 text-[11px] text-warning"><span>{notice}</span><button type="button" onClick={() => go("Odds screen", { odds: { tab: "diagnostics", sport } })} className="underline underline-offset-2">Feed diagnostics</button></p>}
      {board.isLoading && !data ? <p className="px-5 py-10 text-center text-xs text-muted">Loading today&apos;s lines…</p>
        : board.error && !data ? <p className="px-5 py-10 text-center text-xs text-danger">{board.error instanceof Error ? board.error.message : "Lines are unavailable."} <button type="button" onClick={() => void board.refetch()} className="ml-1 underline">Retry</button></p>
        : games.length ? <>
          <div className="hidden grid-cols-[minmax(180px,1fr)_repeat(3,minmax(0,1fr))] gap-3 px-5 pt-3 text-[9px] font-semibold uppercase tracking-wider text-muted lg:grid"><span>Game</span>{MARKETS.map((market) => <span key={market.type}>{market.label}</span>)}</div>
          <ul className="divide-y divide-line">{games.map(({ game, selections }) => <GameMarkets key={game.id} game={game} selections={selections} sport={sport} books={data?.books ?? []} />)}</ul>
        </>
        : <div className="px-5 py-10 text-center" role={feed.kind === "unavailable" ? "alert" : undefined}>
          {feed.kind === "unavailable" ? <AlertTriangle size={22} className="mx-auto text-warning" /> : <ReceiptText size={22} className="mx-auto text-muted" />}
          <p className="mt-3 text-sm font-semibold">{feed.title}</p>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted">{feed.detail}</p>
          {(feed.kind === "unavailable" || feed.kind === "connecting") && <div className="mt-3 flex justify-center gap-3 text-xs">
            <button type="button" onClick={() => void board.refetch()} className="rounded-lg border border-line px-3 py-1.5 text-muted hover:border-accent-border hover:text-foreground">Retry</button>
            <button type="button" onClick={() => go("Odds screen", { odds: { tab: "diagnostics", sport } })} className="rounded-lg border border-line px-3 py-1.5 text-muted hover:border-accent-border hover:text-foreground">Feed diagnostics <span aria-hidden="true" className="inline-block rtl:-scale-x-100">→</span></button>
          </div>}
        </div>}
    </div>

    <SimWagers />

    <div role="status">{message && <div className="mb-4 flex justify-between rounded-lg border border-line bg-panel px-4 py-3 text-xs text-muted"><span>{message}</span><button type="button" onClick={() => setMessage("")} aria-label="Dismiss status"><X size={14} /></button></div>}</div>
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-panel p-3">
      <div className="relative min-w-0 basis-48 grow"><Search className="absolute start-3 top-2.5 text-muted" size={15} /><input id="bet-history-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Event, team, sport, or sportsbook" aria-label="Search your bets" className="w-full rounded-lg border border-line bg-surface-sunken py-2 ps-9 pe-3 text-xs outline-hidden focus:border-focus" /></div>
      {["all", "pending", "win", "loss", "push"].map((item) => <button key={item} type="button" onClick={() => setFilter(item)} aria-pressed={filter === item} className={`rounded-lg px-3 py-2 text-[10px] capitalize ${filter === item ? "bg-accent-selected text-accent underline underline-offset-2" : "text-muted hover:text-foreground"}`}>{item === "all" ? "All bets" : item}</button>)}
    </div>
    <div className="overflow-hidden rounded-2xl border border-line bg-panel">
      <div className="border-b border-line px-5 py-4"><h3 ref={historyHeading} tabIndex={-1} className="text-sm font-semibold">Bet history <span className="ml-1 rounded-sm bg-surface-muted px-1.5 py-0.5 text-[10px] text-muted">{visible.length}</span></h3><p className="mt-1 text-[11px] text-muted">Every bet, newest first. Share a pending bet as a community pick.</p></div>
      {betsStatus === "error" && !bets.length ? <div className="p-4"><QueryError message="Couldn’t load bet history." onRetry={onRetryBets} /></div>
        : <BetTable bets={visible} shared={sharedQuery.data?.shared} onShare={sharedQuery.isSuccess ? setSharing : undefined}
            empty={betsStatus === "pending" ? "Loading bet history…" : search.trim() || filter !== "all" ? "No bets match your search or filter." : "No bets placed yet. Choose a price above to start a bet."} />}
      {sharedQuery.isError && <div className="p-4"><QueryError message="Couldn’t load pick sharing status." onRetry={() => void sharedQuery.refetch()} /></div>}
    </div>
  </section>;
}
