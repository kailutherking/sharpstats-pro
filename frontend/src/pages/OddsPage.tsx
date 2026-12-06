import { useRefreshInterval, useUpdatesPaused } from "../lib/autoRefresh";
import { ConfirmAction } from "../components/ConfirmAction";
import { QueryError } from "../components/QueryError";
import { NcaaFutures } from "../components/ncaa/NcaaHub";
import { useNavStore } from "../lib/navStore";
import { slipLegFor } from "../lib/slipLegs";
import { useBetSlip } from "../lib/betSlipStore";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Clock3, RefreshCw, Star, Wifi, WifiOff, X } from "lucide-react";
import { api } from "../lib/api";
import type { AlertRule, AlertRuleInput, BookPrice, OddsAlert, OddsFavorite, OddsGame, OddsSport, PropRow, SearchResult, Selection, SportsbookRow } from "../lib/oddsTypes";
import { useOddsStream } from "../lib/useOddsStream";
import type { StreamState } from "../lib/useOddsStream";
import { formatUpdated } from "../lib/statsFormat";
import { LoadingBlock, Segmented } from "../components/stats/StatsUi";
import { OddsDashboard } from "../components/odds/OddsDashboard";
import { EMPTY_ODDS_FILTERS, OddsFilters } from "../components/odds/OddsFilters";
import type { OddsFilterState } from "../components/odds/OddsFilters";
import { OddsSearch } from "../components/odds/OddsSearch";
import { MarketBoard } from "../components/odds/MarketBoard";
import { BookComparison } from "../components/odds/BookComparison";
import { LineHistoryDrawer, MovementView } from "../components/odds/LineMovement";
import { ArbitrageScanner, EvScanner } from "../components/odds/Scanners";
import { EMPTY_PROP_FILTERS, PropResearch } from "../components/odds/PropResearch";
import type { PropFilterState } from "../components/odds/PropResearch";
import { ALERT_LABELS, AlertsPanel } from "../components/odds/AlertsPanel";
import { ClvTracker } from "../components/odds/ClvTracker";
import { GameDrawer } from "../components/odds/GameDrawer";
import { bookName, Notice } from "../components/odds/OddsUi";
import { InjuryImpactPanel } from "../components/injuries/InjuryImpactPanel";
import { OddsDiagnosticsPanel } from "../components/odds/OddsDiagnostics";

type Tab = "board" | "shop" | "ev" | "arbitrage" | "props" | "movement" | "injuries" | "alerts" | "clv" | "diagnostics";
const TABS: Array<{ value: Tab; label: string }> = [
  { value: "board", label: "Market board" }, { value: "shop", label: "Line shopping" }, { value: "ev", label: "+EV scanner" },
  { value: "arbitrage", label: "Arbitrage" }, { value: "props", label: "Player props" }, { value: "movement", label: "Line movement" }, { value: "injuries", label: "Injury impact" },
  { value: "alerts", label: "Alerts" }, { value: "clv", label: "CLV tracker" }, { value: "diagnostics", label: "Diagnostics" },
];
const SPORTS: Array<{ value: OddsSport; label: string }> = [{ value: "nba", label: "NBA" }, { value: "nfl", label: "NFL" }, { value: "mlb", label: "MLB" }, { value: "nhl", label: "NHL" }, { value: "ncaab", label: "NCAAB" }];
const SPORT_KEY = "sharpstats_odds_sport";
const POLL_MS = 30_000;

function storedSport(): OddsSport {
  try {
    const value = localStorage.getItem(SPORT_KEY);
    return value === "nba" || value === "nfl" || value === "mlb" || value === "nhl" || value === "ncaab" ? value : "nba";
  } catch {
    return "nba";
  }
}


function matchesRule(rule: AlertRule, alert: OddsAlert): boolean {
  if (!rule.active || rule.type !== alert.type) { return false; }
  if (rule.sport && rule.sport !== alert.sport) { return false; }
  if (rule.market && rule.market !== alert.market) { return false; }
  if (rule.book && rule.book !== alert.book) { return false; }
  if (rule.query && !`${alert.title} ${alert.message} ${alert.game}`.toLowerCase().includes(rule.query.toLowerCase())) { return false; }
  if (rule.minValue !== null && (alert.value === null || Math.abs(alert.value) < rule.minValue)) { return false; }
  return true;
}

function ConnectionPill({ state, paused }: { state: StreamState; paused: boolean }) {
  const live = !paused && state === "live";
  const label = paused ? "Automatic updates paused" : live ? "Live stream" : state === "connecting" ? "Connecting…" : state === "reconnecting" ? "Reconnecting…" : "Checking for updates periodically";
  return (
    <span className={`flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-[11px] ${live ? "border-accent-border text-accent" : "border-line text-warning"}`} title="Connection status">
      {live ? <Wifi size={13} /> : <WifiOff size={13} />}{label}
    </span>
  );
}

export function OddsPage() {
  const queryClient = useQueryClient();
  const paused = useUpdatesPaused();
  const pollingInterval = useRefreshInterval(POLL_MS);
  const slowerInterval = useRefreshInterval(60_000);
  const [sport, setSportState] = useState<OddsSport>(storedSport);
  const [tab, setTab] = useState<Tab>("board");
  const [filters, setFilters] = useState<OddsFilterState>(EMPTY_ODDS_FILTERS);
  const [search, setSearch] = useState("");
  const [historyFor, setHistoryFor] = useState<Selection | null>(null);
  const [gameFor, setGameFor] = useState<string | null>(null);
  const [propFilters, setPropFilters] = useState<PropFilterState>(EMPTY_PROP_FILTERS);
  const [arbTotal, setArbTotal] = useState(100);
  const [alertsMine, setAlertsMine] = useState(false);
  const [deletingRule, setDeletingRule] = useState<AlertRule | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [toasts, setToasts] = useState<Array<OddsAlert>>([]);
  const [message, setMessage] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const invalidateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setSport = (next: OddsSport) => {
    setSportState(next);
    setFilters(EMPTY_ODDS_FILTERS);
    setPropFilters(EMPTY_PROP_FILTERS);
    setSearch("");
    try { localStorage.setItem(SPORT_KEY, next); } catch { /* storage unavailable */ }
  };
  const oddsTarget = useNavStore((state) => state.odds);
  const consumeOdds = useNavStore((state) => state.consumeOdds);
  // Deep link from Make A Bet (player props, futures).
  useEffect(() => {
    if (!oddsTarget) { return; }
    if (oddsTarget.sport) { setSport(oddsTarget.sport); }
    if (oddsTarget.tab && TABS.some((item) => item.value === oddsTarget.tab)) { setTab(oddsTarget.tab as Tab); }
    consumeOdds();
  }, [oddsTarget, consumeOdds]);

  const boardParams = useMemo(() => ({
    sport, category: filters.market ? undefined : filters.category, market: filters.market || undefined, book: filters.book || undefined,
    date: filters.date || undefined, q: search.trim().length >= 2 ? search.trim() : undefined,
    evOnly: filters.evOnly, arbOnly: filters.arbOnly, live: filters.live, pregame: filters.pregame,
  }), [filters, search, sport]);

  const board = useQuery({
    queryKey: ["odds-board", boardParams],
    queryFn: () => api.oddsBoard(boardParams),
    refetchInterval: pollingInterval,
    placeholderData: (previous) => previous?.sport === sport ? previous : undefined,
  });
  const data = board.data?.sport === sport ? board.data : undefined;
  const keyless = data?.status.mode === "espn";

  const sportsbooks = useQuery({ queryKey: ["odds-sportsbooks"], queryFn: api.oddsSportsbooks, staleTime: 60_000 });
  const favorites = useQuery({ queryKey: ["odds-favorites"], queryFn: api.oddsFavorites });
  const movement = useQuery({ queryKey: ["odds-movement", sport], queryFn: () => api.oddsMovement(sport), enabled: tab === "movement", refetchInterval: pollingInterval });
  const ev = useQuery({ queryKey: ["odds-ev", sport], queryFn: () => api.oddsEv(sport), enabled: tab === "ev", refetchInterval: pollingInterval });
  const arbitrage = useQuery({ queryKey: ["odds-arbitrage", sport, arbTotal], queryFn: () => api.oddsArbitrage(sport, arbTotal), enabled: tab === "arbitrage", refetchInterval: pollingInterval, placeholderData: keepPreviousData });
  const propParams = useMemo(() => ({
    sport, gameId: propFilters.gameId || undefined, market: propFilters.market || undefined, player: propFilters.player.trim() || undefined,
    team: propFilters.team.trim() || undefined, book: propFilters.book || undefined, date: propFilters.date || undefined, type: propFilters.type || undefined,
  }), [propFilters, sport]);
  const props = useQuery({ queryKey: ["odds-props", propParams], queryFn: () => api.oddsProps(propParams), enabled: tab === "props", refetchInterval: slowerInterval, placeholderData: keepPreviousData });
  const alerts = useQuery({ queryKey: ["odds-alerts", sport, alertsMine], queryFn: () => api.oddsAlerts({ sport, mine: alertsMine }), refetchInterval: slowerInterval });
  const clv = useQuery({ queryKey: ["odds-clv"], queryFn: api.oddsClv, enabled: tab === "clv", refetchInterval: slowerInterval });

  const games = useMemo(() => new Map<string, OddsGame>((data?.games ?? []).map((game) => [game.id, game])), [data]);
  const books = data?.books ?? [];
  const rules = useMemo(() => alerts.data?.rules ?? [], [alerts.data]);
  const rulesRef = useRef(rules);
  useLayoutEffect(() => { rulesRef.current = rules; }, [rules]);

  const stream = useOddsStream(sport, {
    onUpdate: () => {
      if (invalidateTimer.current) { clearTimeout(invalidateTimer.current); }
      invalidateTimer.current = setTimeout(() => {
        for (const key of ["odds-board", "odds-movement", "odds-ev", "odds-arbitrage", "odds-props", "odds-history", "odds-game"]) { void queryClient.invalidateQueries({ queryKey: [key] }); }
      }, 800);
    },
    onAlerts: (incoming) => {
      void queryClient.invalidateQueries({ queryKey: ["odds-alerts"] });
      const notify = incoming.filter((alert) => alert.severity === "high" || rulesRef.current.some((rule) => matchesRule(rule, alert)));
      if (notify.length) { setToasts((current) => current.concat(notify.filter((alert) => !current.some((item) => item.id === alert.id))).slice(0, 3)); }
    },
  });

  useEffect(() => () => { if (invalidateTimer.current) { clearTimeout(invalidateTimer.current); } }, [paused, sport]);

  async function refresh() {
    setRefreshing(true);
    try {
      await api.oddsRefresh(sport);
      for (const key of ["odds-board", "odds-movement", "odds-ev", "odds-arbitrage", "odds-props", "odds-alerts"]) { await queryClient.invalidateQueries({ queryKey: [key] }); }
      setMessage("Odds refresh complete.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Refresh failed");
    } finally {
      setRefreshing(false);
    }
  }

  const openSelection = useCallback((selectionId: string) => {
    const selection = data?.selections.find((item) => item.id === selectionId);
    if (selection) { setHistoryFor(selection); return; }
    // Not in the current board filter (e.g. a prop): open with minimal info; the drawer loads live data.
    const [gameId = "", market = "", participant = "", side = ""] = selectionId.split("|");
    setHistoryFor({
      id: selectionId, pairId: "", gameId, sport, market, marketLabel: data?.markets.find((item) => item.key === market)?.label ?? market,
      category: "game", type: "moneyline", period: "game", selection: side, participant, point: null,
      label: participant ? `${participant} ${side}` : side, books: [], best: null, worst: null, average: null, fair: null, ev: null, edge: null, kelly: null,
      tier: null, risk: null, confidence: null, arbitrage: null, signals: { steam: false, sharp: false, reverse: false, moves: 0, lastMoveAt: null }, updatedAt: "",
    });
  }, [data, sport]);

  const addToSlip = useBetSlip((state) => state.add);
  function slip(selection: Selection, price: BookPrice) {
    addToSlip(slipLegFor(sport, selection, price, games.get(selection.gameId)?.label ?? "", bookName(books, price.book)));
  }


  function pickSearch(result: SearchResult) {
    if (result.sport && result.sport !== sport) { setSport(result.sport); }
    setSearch("");
    if (result.kind === "game" || result.kind === "team") { if (result.gameId) { setGameFor(result.gameId); } return; }
    if (result.kind === "player" || result.kind === "prop") {
      setTab("props");
      setPropFilters({ ...EMPTY_PROP_FILTERS, player: result.kind === "player" ? result.label : result.player ?? result.selectionId?.split("|")[2] ?? "", market: result.market ?? "", gameId: result.gameId ?? "" });
      return;
    }
    if (result.kind === "market" && result.market) {
      const market = (!result.sport || result.sport === sport) ? data?.markets.find((item) => item.key === result.market) : undefined;
      if (market?.category === "prop" || result.detail.endsWith(" · prop")) { setTab("props"); setPropFilters({ ...EMPTY_PROP_FILTERS, market: result.market }); return; }
      setFilters({ ...EMPTY_ODDS_FILTERS, category: market?.category ?? "all", market: result.market });
      setTab("board");
      return;
    }
    if (result.kind === "sportsbook" && result.book) { setFilters({ ...EMPTY_ODDS_FILTERS, book: result.book }); setTab("shop"); }
  }

  async function toggleFavoriteBook(book: SportsbookRow) {
    if (book.id === null) { return; }
    queryClient.setQueryData(["odds-sportsbooks"], (current: { mode: string; sportsbooks: Array<SportsbookRow> } | undefined) => current ? { ...current, sportsbooks: current.sportsbooks.map((item) => item.key === book.key ? { ...item, favorite: !book.favorite } : item) } : current);
    try { await api.favorite(book.id, !book.favorite); } catch (error) { setMessage(error instanceof Error ? error.message : "Could not update favorite"); }
    void queryClient.invalidateQueries({ queryKey: ["odds-sportsbooks"] });
  }

  async function toggleFavorite(favorite: OddsFavorite, enabled: boolean) {
    queryClient.setQueryData(["odds-favorites"], (current: { favorites: Array<OddsFavorite> } | undefined) => ({
      favorites: enabled ? [favorite, ...(current?.favorites ?? [])] : (current?.favorites ?? []).filter((item) => !(item.kind === favorite.kind && item.itemKey === favorite.itemKey)),
    }));
    try { await api.setOddsFavorite(favorite, enabled); } catch (error) { setMessage(error instanceof Error ? error.message : "Could not update favorite"); }
    void queryClient.invalidateQueries({ queryKey: ["odds-favorites"] });
  }

  const favoriteMarkets = (favorites.data?.favorites ?? []).filter((item) => item.kind === "market" && item.sport === sport);
  const currentMarketFavorite = filters.market ? favoriteMarkets.some((item) => item.itemKey === `${sport}:${filters.market}`) : false;


  const status = data?.status;
  const sourceState = status?.connected && !status.lastError ? "Connected" : data?.metrics.lastUpdate ? "Delayed" : "Unavailable";
  const currentQuery = tab === "movement" ? movement : tab === "ev" ? ev : tab === "arbitrage" ? arbitrage
    : tab === "props" ? props : tab === "alerts" ? alerts : tab === "clv" ? clv : null;
  const currentQueryUnavailable = currentQuery?.isError && !currentQuery.data;
  const tabLabel = TABS.find((item) => item.value === tab)?.label ?? "Odds";

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-[10px] font-bold tracking-[0.17em] text-accent">RESEARCH</p>
          <h2 className="font-display text-2xl font-extrabold">Odds screen</h2>
          <p className="mt-1.5 text-sm text-muted">Real-time prices, line movement, +EV and arbitrage across every connected sportsbook.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ConnectionPill state={stream.state} paused={paused} />
          <span className={`flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-[11px] ${sourceState === "Connected" ? "border-line text-muted" : "border-warning-border text-warning"}`} title={status?.label}>
            <span className={`h-1.5 w-1.5 rounded-full ${sourceState === "Connected" ? "bg-positive" : "bg-warning"}`} />
            {sourceState}{status && <span className="text-foreground">· {status.label}</span>}
          </span>
          <span className="flex items-center gap-1.5 rounded-xl border border-line px-3 py-2.5 text-[11px] text-muted">
            <Clock3 size={13} className="text-accent" />Last Updated: <span className="text-foreground">{formatUpdated(data?.metrics.lastUpdate ?? undefined)}</span>
          </span>
          <button type="button" onClick={() => { if (!refreshing) { void refresh(); } }} aria-disabled={refreshing} aria-busy={refreshing} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2.5 text-xs text-muted hover:text-foreground disabled:opacity-60">
            <RefreshCw size={14} className={refreshing ? "motion-safe:animate-spin text-accent" : ""} />{refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented label="League" value={sport} onChange={setSport} options={SPORTS} />
        <OddsSearch value={search} onChange={setSearch} onPick={pickSearch} />
      </div>
      {tab !== "props" && tab !== "alerts" && tab !== "clv" && tab !== "injuries" && tab !== "diagnostics" && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <OddsFilters value={filters} onChange={setFilters} markets={data?.markets ?? []} books={books} keyless={keyless} />
          {filters.market && (
            <button type="button" onClick={() => void toggleFavorite({ kind: "market", itemKey: `${sport}:${filters.market}`, label: data?.markets.find((item) => item.key === filters.market)?.label ?? filters.market, sport }, !currentMarketFavorite)}
              aria-pressed={currentMarketFavorite} className={`flex items-center gap-1 rounded-lg border px-3 py-2 text-[11px] ${currentMarketFavorite ? "border-selection-edge bg-accent-subtle text-accent" : "border-line text-muted hover:text-foreground"}`}>
              <Star size={11} className={currentMarketFavorite ? "fill-current" : ""} />{currentMarketFavorite ? "Favorite market" : "Save market"}
            </button>
          )}
        </div>
      )}
      {favoriteMarkets.length > 0 && tab !== "props" && tab !== "alerts" && tab !== "clv" && tab !== "injuries" && tab !== "diagnostics" && (
        <div className="mb-4 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[10px] font-semibold tracking-wider text-muted">FAVORITE MARKETS</span>
          {favoriteMarkets.map((item) => {
            const key = item.itemKey.split(":")[1] ?? "";
            const market = data?.markets.find((entry) => entry.key === key);
            return (
              <span key={item.itemKey} className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] ${filters.market === key ? "border-selection-edge text-accent" : "border-line text-secondary"}`}>
                <button type="button" onClick={() => setFilters({ ...EMPTY_ODDS_FILTERS, category: market?.category ?? "all", market: key })}>{item.label}</button>
                <button type="button" aria-label={`Remove ${item.label} from favorites`} onClick={() => void toggleFavorite(item, false)} className="text-muted hover:text-foreground"><X size={10} /></button>
              </span>
            );
          })}
        </div>
      )}

      <div role="status">{message && <div className="mb-4 flex items-center justify-between gap-2 rounded-lg border border-line bg-panel px-4 py-3 text-sm"><span>{message}</span><button type="button" className="grid size-8 place-items-center rounded-md text-muted" onClick={() => setMessage("")} aria-label="Dismiss status"><X size={14} /></button></div>}</div>
      {status?.lastError ? <div className="mb-4"><Notice tone="error">{data?.metrics.lastUpdate ? "Odds couldn’t be refreshed. Showing the latest saved prices." : "The odds provider hasn’t supplied any prices yet."}</Notice></div>
        : status?.warning || keyless ? <div className="mb-4"><Notice tone="warn">Odds coverage is limited. Some markets may have fewer books or no prices.</Notice></div> : null}
      {status?.pacing || status?.throttled ? <div className="mb-4"><Notice tone="info">The provider is limiting refreshes. Saved prices may be older than usual.</Notice></div> : null}

      {data && <OddsDashboard metrics={data.metrics} books={books} onOpen={(next) => setTab(next)} />}
      <div className="mb-4"><Segmented label="Odds views" value={tab} onChange={setTab} options={TABS.map((item) => item.value === "alerts" && alerts.data?.alerts.length ? { ...item, label: `Alerts (${alerts.data.alerts.length})` } : item)} /></div>
      {(tab === "board" || tab === "shop") && !data && (board.isPending ? <LoadingBlock label="Loading sportsbook odds…" /> : <QueryError message="Couldn’t load sportsbook odds." onRetry={() => void board.refetch()} />)}
      {currentQueryUnavailable ? <QueryError message={`Couldn’t load ${tabLabel.toLowerCase()}.`} onRetry={() => void currentQuery.refetch()} /> : <>
          {tab === "board" && sport === "ncaab" && <div className="mb-4"><NcaaFutures /></div>}
          {tab === "board" && data && <MarketBoard selections={data.selections} games={games} books={books} sizing={data.sizing} bookFilter={filters.book} onHistory={setHistoryFor} onSlip={slip} onGame={setGameFor} />}
          {tab === "shop" && data && <BookComparison selections={data.selections} games={games} books={books} sportsbooks={sportsbooks.data?.sportsbooks} onToggleFavoriteBook={(book) => void toggleFavoriteBook(book)} onHistory={setHistoryFor} onGame={setGameFor} />}
          {tab === "ev" && <EvScanner data={ev.data?.sport === sport ? ev.data : undefined} books={books} loading={ev.isLoading} keyless={keyless} onOpen={openSelection} />}
          {tab === "arbitrage" && <ArbitrageScanner data={arbitrage.data?.sport === sport ? arbitrage.data : undefined} books={books} loading={arbitrage.isLoading} keyless={keyless} total={arbTotal} onTotal={setArbTotal} onOpen={openSelection} />}
          {tab === "props" && (
            <PropResearch data={props.data?.sport === sport ? props.data : undefined} loading={props.isLoading || props.isFetching && !props.data} filters={propFilters} onFilters={setPropFilters} books={books}
              favorites={favorites.data?.favorites ?? []}
              onFavorite={(row: PropRow, enabled) => void toggleFavorite({ kind: "prop", itemKey: row.id, label: `${row.player} · ${row.marketLabel}`, sport }, enabled)}
              onOpen={openSelection} />
          )}
          {tab === "movement" && <MovementView data={movement.data?.sport === sport ? movement.data : undefined} books={books} loading={movement.isLoading} onOpen={openSelection} />}
          {tab === "injuries" && <InjuryImpactPanel league={sport} limit={20} />}
          {tab === "alerts" && (alerts.isPending ? <LoadingBlock label="Loading alerts…" /> : (
            <AlertsPanel alerts={alerts.data?.alerts ?? []} rules={rules} sport={sport} markets={data?.markets ?? []} books={books} mine={alertsMine} onMine={setAlertsMine}
              onCreate={async (rule: AlertRuleInput) => { await api.createAlertRule(rule); await queryClient.invalidateQueries({ queryKey: ["odds-alerts"] }); setMessage("Alert rule created."); }}
              onToggle={(rule) => void api.updateAlertRule(rule.id, !rule.active).then(() => queryClient.invalidateQueries({ queryKey: ["odds-alerts"] })).catch((error: unknown) => setMessage(error instanceof Error ? error.message : "Could not update rule"))}
              onDelete={(rule) => { setDeleteError(""); setDeletingRule(rule); }}
              onOpen={(alert) => {
                if (alert.type.startsWith("injury")) { if (games.has(alert.gameId)) { setGameFor(alert.gameId); } else { setTab("injuries"); } return; }
                if (alert.sideId) { openSelection(alert.sideId); } else { setGameFor(alert.gameId); }
              }} />
          ))}
          {tab === "clv" && <ClvTracker data={clv.data} loading={clv.isLoading} />}
          {tab === "diagnostics" && <OddsDiagnosticsPanel />}
        </>}
      {data && <p className="mt-4 text-xs text-muted">Odds source: {data.status.label}. Confirm the current price with the sportsbook before using it.</p>}

      {deletingRule && <ConfirmAction title={`Delete “${deletingRule.name}”?`} confirmLabel="Delete rule" onClose={() => setDeletingRule(null)} onConfirm={async () => {
        try {
          setDeleteError("");
          await api.deleteAlertRule(deletingRule.id);
          await queryClient.invalidateQueries({ queryKey: ["odds-alerts"] });
          setDeletingRule(null);
          setMessage("Alert rule deleted.");
        } catch { setDeleteError("Couldn’t delete this rule. Try again."); }
      }}>
        <p>You’ll stop receiving alerts from this rule.</p>
        {deleteError && <p role="alert" className="mt-2 text-danger">{deleteError}</p>}
      </ConfirmAction>}

      {historyFor && <LineHistoryDrawer sport={sport} selection={historyFor} books={books} onClose={() => setHistoryFor(null)} />}
      {gameFor && <GameDrawer sport={sport} gameId={gameFor} books={books} keyless={keyless} onClose={() => setGameFor(null)} onHistory={(selection) => { setHistoryFor(selection); }} />}

      <div aria-live="polite" className="pointer-events-none fixed bottom-[calc(8rem+env(safe-area-inset-bottom))] end-4 z-60 flex max-h-[45dvh] w-[min(360px,calc(100vw-2rem))] flex-col gap-2 overflow-y-auto overscroll-contain lg:bottom-20">
          {toasts.map((alert) => (
            <div key={alert.id} className="pointer-events-auto rounded-xl border border-accent-border bg-panel p-3 shadow-2xl">
              <div className="flex items-start justify-between gap-2">
                <button type="button" onClick={() => { setTab("alerts"); setToasts((current) => current.filter((item) => item.id !== alert.id)); }} className="min-w-0 text-start">
                  <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-accent"><Bell size={11} />{ALERT_LABELS[alert.type]}</p>
                  <p className="mt-1 text-xs font-semibold wrap-anywhere text-foreground">{alert.title}</p>
                  <p className="mt-0.5 text-xs wrap-anywhere text-muted">{alert.message}</p>
                </button>
                <button type="button" aria-label={`Dismiss ${alert.title}`} onClick={() => setToasts((current) => current.filter((item) => item.id !== alert.id))} className="text-muted hover:text-foreground"><X size={13} /></button>
              </div>
            </div>
          ))}
      </div>
    </section>
  );
}
