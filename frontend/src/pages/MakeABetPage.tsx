import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
export function BetTable({ bets, shared, onShare, empty = "No bets placed yet." }: { bets: Bet[]; shared?: Record<string, number>; onShare?: (bet: Bet) => void; empty?: string }) {
  return <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left"><thead><tr className="text-[9px] font-semibold tracking-wider text-[#738087]"><th className="px-5 py-3">MATCHUP</th><th className="px-3 py-3">ODDS</th><th className="px-3 py-3">STAKE</th><th className="px-3 py-3">RESULT</th><th className="px-5 py-3 text-right">P/L</th></tr></thead><tbody>
    {bets.length ? bets.map((bet) => <tr key={bet.id} className="border-t border-line/80 text-xs">
      <td className="px-5 py-3.5"><p className="font-medium text-white">{bet.team_player ? `${bet.team_player} · ` : ""}{bet.event}</p><p className="mt-1 text-[10px] text-muted">{bet.sport} · {bet.bet_type} · {bet.sportsbook}{shared?.[bet.id] ? <span className="ml-1.5 rounded bg-lime/10 px-1 py-0.5 text-[9px] font-semibold text-lime">SHARED</span> : onShare && bet.result === "pending" ? <button type="button" onClick={() => onShare(bet)} className="ml-1.5 inline-flex items-center gap-0.5 rounded border border-line px-1.5 py-0.5 text-[9px] font-semibold text-[#c5f467] hover:bg-white/[0.04]"><Share2 size={9} />Share pick</button> : null}</p></td>
      <td className="px-3 py-3.5 text-[#d9e0dc]">{Number(bet.odds).toFixed(2)}</td>
      <td className="px-3 py-3.5 text-[#d9e0dc]">{usd(Number(bet.stake))}</td>
      <td className="px-3 py-3.5"><ResultBadge result={bet.cancelled ? "cancelled" : bet.result} /></td>
      <td className={`px-5 py-3.5 text-right font-semibold ${Number(bet.profit_loss) > 0 ? "text-lime" : Number(bet.profit_loss) < 0 ? "text-rose-400" : "text-muted"}`}>{bet.result === "pending" || bet.cancelled ? "—" : `${Number(bet.profit_loss) > 0 ? "+" : ""}${usd(Number(bet.profit_loss))}`}</td>
    </tr>) : <tr><td colSpan={5} className="px-5 py-10 text-center text-sm text-muted">{empty}</td></tr>}
  </tbody></table></div>;
}

function ResultBadge({ result }: { result: string }) {
  const color = result === "win" ? "bg-lime/10 text-lime" : result === "loss" ? "bg-rose-400/10 text-rose-400" : result === "push" || result === "cancelled" ? "bg-slate-400/10 text-slate-300" : "bg-amber-400/10 text-amber-300";
  return <span className={`rounded-md px-2 py-1 text-[9px] font-semibold capitalize ${color}`}>{result}</span>;
}

/** Game lines for one game: the best price per side, one tap to add to the slip. */
function GameMarkets({ game, selections, sport, books }: { game: OddsGame; selections: Selection[]; sport: OddsSport; books: Parameters<typeof bookName>[0] }) {
  const legs = useBetSlip((state) => state.legs);
  const add = useBetSlip((state) => state.add);
  const order = (selection: Selection) => selection.selection === game.awayTeam || selection.selection === "Over" ? 0 : 1;
  return <li className="grid gap-3 px-5 py-4 lg:grid-cols-[minmax(180px,1fr)_repeat(3,minmax(0,1fr))] lg:items-center">
    <div><p className="text-xs font-semibold text-white">{game.awayTeam}</p><p className="text-xs font-semibold text-white">{game.homeTeam}</p><p className="mt-1 text-[10px] text-muted">{game.status === "live" ? <span className="font-semibold text-rose-400">LIVE</span> : startTime(game.commenceTime)}</p></div>
    {MARKETS.map((market) => {
      const sides = selections.filter((selection) => selection.type === market.type).sort((a, b) => order(a) - order(b)).slice(0, 2);
      return <div key={market.type}>
        <p className="mb-1 text-[9px] font-semibold uppercase tracking-wider text-muted lg:hidden">{market.label}</p>
        <div className="grid grid-cols-2 gap-1.5">{sides.length ? sides.map((selection) => {
          const price = bestPrice(selection);
          if (!price) return <span key={selection.id} className="rounded-lg border border-line px-2 py-2 text-center text-[10px] text-muted">—</span>;
          const onSlip = legs.some((leg) => leg.key === selection.id);
          const line = price.point === null ? "" : market.type === "spread" ? `${price.point > 0 ? "+" : ""}${price.point} ` : `${selection.selection === "Over" ? "O" : "U"} ${price.point} `;
          const who = market.type === "total" ? "" : (selection.selection === game.awayTeam ? game.awayAbbr : game.homeAbbr) ?? selection.selection.split(" ").slice(-1)[0];
          return <button key={selection.id} type="button" onClick={() => add(slipLegFor(sport, selection, price, game.label, bookName(books, price.book)))} aria-pressed={onSlip}
            aria-label={`Add ${selection.selection}${price.point !== null ? ` ${price.point}` : ""} ${market.label} at ${american(price.american)} to the bet slip`}
            className={`rounded-lg border px-2 py-1.5 text-center transition ${onSlip ? "border-lime bg-lime/10" : "border-line bg-[#0c1114] hover:border-[#536048]"}`}>
            <span className="block truncate text-[10px] text-muted">{who ? `${who} ` : ""}{line}</span>
            <span className={`block text-xs font-bold ${onSlip ? "text-lime" : "text-white"}`}>{american(price.american)}</span>
          </button>;
        }) : <span className="col-span-2 rounded-lg border border-line px-2 py-2 text-center text-[10px] text-muted">No line</span>}</div>
      </div>;
    })}
  </li>;
}

export function MakeABetPage({ bets, search, setSearch }: { bets: Bet[]; search: string; setSearch: (value: string) => void }) {
  const [sport, setSport] = useState<OddsSport>("nba");
  const [filter, setFilter] = useState("all");
  const [sharing, setSharing] = useState<Bet | null>(null);
  const [message, setMessage] = useState("");
  const setOpen = useBetSlip((state) => state.setOpen);
  const go = useNavStore((state) => state.go);
  const board = useQuery({
    queryKey: ["slip-board", sport],
    queryFn: () => api.oddsBoard({ sport, category: "game", context: "slip" }),
    refetchInterval: 60_000,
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
    {sharing && <SharePickModal bet={sharing} onClose={() => setSharing(null)} onShared={() => { void sharedQuery.refetch(); setMessage("Pick shared to the community."); }} />}
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div><p className="mb-2 text-[10px] font-bold tracking-[0.17em] text-lime">WORKSPACE</p><h2 className="font-display text-2xl font-extrabold">Make A Bet</h2><p className="mt-1.5 text-sm text-muted">Back your research against real lines with your Research Bankroll. Bets are graded automatically from final scores and feed your analytics.</p></div>
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-2 rounded-xl bg-lime px-4 py-2.5 text-xs font-bold text-[#11170c]"><Plus size={15} />Place Bet</button>
    </div>

    <div className="mb-4 overflow-hidden rounded-2xl border border-line bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div><p className="text-sm font-semibold">Markets</p><p className="mt-1 text-[11px] text-muted">Best available price per side. Tap a price to add it to your slip; add two or more and switch the slip to Parlay.</p></div>
        <Segmented label="League" value={sport} onChange={setSport} options={SPORTS} />
      </div>
      <div className="flex flex-wrap gap-2 border-b border-line px-5 py-3 text-[11px]">
        <button type="button" onClick={() => go("Odds screen", { odds: { tab: "props", sport } })} className="rounded-lg border border-line px-3 py-1.5 text-muted hover:border-[#536048] hover:text-white">Player props →</button>
        <button type="button" onClick={() => go("Odds screen", { odds: { tab: "board", sport } })} className="rounded-lg border border-line px-3 py-1.5 text-muted hover:border-[#536048] hover:text-white">Alternate & period lines →</button>
        {sport === "ncaab" && <button type="button" onClick={() => go("Odds screen", { odds: { tab: "board", sport: "ncaab" } })} className="rounded-lg border border-line px-3 py-1.5 text-muted hover:border-[#536048] hover:text-white">NCAA futures →</button>}
      </div>
      {notice && games.length > 0 && <p className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-amber-950/20 px-5 py-2.5 text-[11px] text-amber-200"><span>{notice}</span><button type="button" onClick={() => go("Odds screen", { odds: { tab: "diagnostics", sport } })} className="underline decoration-amber-200/40 hover:decoration-amber-200">Feed diagnostics</button></p>}
      {board.isLoading && !data ? <p className="px-5 py-10 text-center text-xs text-muted">Loading today's lines…</p>
        : board.error && !data ? <p className="px-5 py-10 text-center text-xs text-rose-300">{board.error instanceof Error ? board.error.message : "Lines are unavailable."} <button type="button" onClick={() => void board.refetch()} className="ml-1 underline">Retry</button></p>
        : games.length ? <>
          <div className="hidden grid-cols-[minmax(180px,1fr)_repeat(3,minmax(0,1fr))] gap-3 px-5 pt-3 text-[9px] font-semibold uppercase tracking-wider text-muted lg:grid"><span>Game</span>{MARKETS.map((market) => <span key={market.type}>{market.label}</span>)}</div>
          <ul className="divide-y divide-line">{games.map(({ game, selections }) => <GameMarkets key={game.id} game={game} selections={selections} sport={sport} books={data?.books ?? []} />)}</ul>
        </>
        : <div className="px-5 py-10 text-center" role={feed.kind === "unavailable" ? "alert" : undefined}>
          {feed.kind === "unavailable" ? <AlertTriangle size={22} className="mx-auto text-amber-300" /> : <ReceiptText size={22} className="mx-auto text-muted" />}
          <p className="mt-3 text-sm font-semibold">{feed.title}</p>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted">{feed.detail}</p>
          {(feed.kind === "unavailable" || feed.kind === "connecting") && <div className="mt-3 flex justify-center gap-3 text-[11px]">
            <button type="button" onClick={() => void board.refetch()} className="rounded-lg border border-line px-3 py-1.5 text-muted hover:border-[#536048] hover:text-white">Retry</button>
            <button type="button" onClick={() => go("Odds screen", { odds: { tab: "diagnostics", sport } })} className="rounded-lg border border-line px-3 py-1.5 text-muted hover:border-[#536048] hover:text-white">Feed diagnostics →</button>
          </div>}
        </div>}
    </div>

    <SimWagers />

    {message && <div className="mb-4 flex justify-between rounded-lg border border-line bg-panel px-4 py-3 text-xs text-muted">{message}<button type="button" onClick={() => setMessage("")} aria-label="Dismiss"><X size={14} /></button></div>}
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-panel p-3">
      <div className="relative min-w-[200px] flex-1"><Search className="absolute left-3 top-2.5 text-muted" size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search event, team, sport, sportsbook..." aria-label="Search your bets" className="w-full rounded-lg border border-line bg-[#0c1114] py-2 pl-9 pr-3 text-xs outline-none focus:border-lime" /></div>
      {["all", "pending", "win", "loss", "push"].map((item) => <button key={item} type="button" onClick={() => setFilter(item)} className={`rounded-lg px-3 py-2 text-[10px] capitalize ${filter === item ? "bg-[#27312a] text-lime" : "text-muted hover:text-white"}`}>{item === "all" ? "All bets" : item}</button>)}
    </div>
    <div className="overflow-hidden rounded-2xl border border-line bg-panel">
      <div className="border-b border-line px-5 py-4"><p className="text-sm font-semibold">Bet history <span className="ml-1 rounded bg-[#20292e] px-1.5 py-0.5 text-[10px] text-muted">{visible.length}</span></p><p className="mt-1 text-[11px] text-muted">Every bet, newest first. Share a pending bet as a community pick.</p></div>
      <BetTable bets={visible} shared={sharedQuery.data?.shared} onShare={setSharing} empty={bets.length ? "No bets match this filter." : "No bets placed yet. Pick a price above to test your first read."} />
    </div>
  </section>;
}
