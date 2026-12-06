import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, ArrowDown, ArrowUp, BrainCircuit, CircleDollarSign, Clock3, RefreshCw,
  ShieldAlert, Sparkles, Target, Zap,
} from "lucide-react";
import type { ReactNode } from "react";
import { api } from "../lib/api";
import type { OddsMovement, ResearchData, ResearchQuote } from "../lib/types";
import { QueryError } from "./QueryError";
import { ScrollTable } from "./ScrollTable";

type View = "Best odds" | "Positive EV" | "Arbitrage" | "Player props" | "Line movement";
const views: Array<View> = ["Best odds", "Positive EV", "Arbitrage", "Player props", "Line movement"];
const sports = [
  { label: "NBA", key: "basketball_nba" },
  { label: "NFL", key: "americanfootball_nfl" },
  { label: "MLB", key: "baseball_mlb" },
  { label: "NHL", key: "icehockey_nhl" },
  { label: "NCAAB", key: "basketball_ncaab" },
];
const money = (value: number) => `${value < 0 ? "-" : ""}$${Math.abs(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (value: number) => `${value >= 0 ? "+" : ""}${(value * 100).toFixed(2)}%`;

export function MarketLab() {
  const [view, setView] = useState<View>("Best odds");
  const [sport, setSport] = useState(sports[0].key);
  const [includeProps, setIncludeProps] = useState(false);
  const [data, setData] = useState<ResearchData | null>(null);
  const [movements, setMovements] = useState<Array<OddsMovement>>([]);
  const [risk, setRisk] = useState<{ bankroll: { current_bankroll: string; unit_size: string }; openStake: number; availableRiskBudget: number } | null>(null);
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [marketFilter, setMarketFilter] = useState("all");
  const [bookFilter, setBookFilter] = useState("all");
  const [modelMessage, setModelMessage] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    setBusy(true);
    setError("");
    try {
      const [marketData, movementData, riskData, modelData] = await Promise.all([
        api.marketScan(sport, includeProps),
        api.marketSnapshots(),
        api.oddsRisk(),
        api.oddsModel(),
      ]);
      if (id !== requestId.current) { return; }
      setData(marketData);
      setMovements(movementData.movements);
      setRisk(riskData);
      setModelMessage(modelData.message);
      setLoadedAt(new Date());
    } catch {
      if (id === requestId.current) { setError("Couldn’t load market research."); }
    } finally {
      if (id === requestId.current) { setBusy(false); }
    }
  }, [includeProps, sport]);

  useEffect(() => { void refresh(); }, [refresh]);

  const positiveEv = useMemo(() => (data?.lines ?? [])
    .filter((line) => line.fairProbability !== null && line.bookCount >= 2 && line.expectedValue !== null && line.expectedValue > 0)
    .sort((a, b) => (b.expectedValue ?? 0) - (a.expectedValue ?? 0)), [data]);
  const props = useMemo(() => (data?.lines ?? []).filter((line) => line.market.startsWith("player_")), [data]);
  const availableBooks = useMemo(() => [...new Set((data?.quotes ?? []).map((line) => line.sportsbook))].sort(), [data]);

  const availableLines = view === "Positive EV" ? positiveEv : view === "Player props" ? props : data?.lines ?? [];
  const filteredLines = availableLines.filter((line) =>
      (marketFilter === "all" || line.market === marketFilter) &&
      (bookFilter === "all" || line.sportsbook === bookFilter) &&
      (!dateFilter || line.commenceTime.slice(0, 10) === dateFilter) &&
      (!search || `${line.event} ${line.outcome} ${line.sportsbook}`.toLowerCase().includes(search.toLowerCase())),
  );
  const hasFilters = Boolean(search || dateFilter || marketFilter !== "all" || bookFilter !== "all");

  const allocations = useMemo(() => {
    const budget = risk?.availableRiskBudget ?? 0;
    const rows = positiveEv.map((line) => {
      const probability = line.fairProbability ?? 0;
      const fullKelly = line.decimalOdds > 1 ? Math.max(0, (probability * line.decimalOdds - 1) / (line.decimalOdds - 1)) : 0;
      return { key: quoteKey(line), raw: Number(risk?.bankroll.current_bankroll ?? 0) * fullKelly * 0.25 };
    });
    const total = rows.reduce((sum, row) => sum + row.raw, 0);
    const scale = total > budget && total > 0 ? budget / total : 1;
    return new Map(rows.map((row) => [row.key, row.raw * scale]));
  }, [positiveEv, risk]);


  const emptyMarket = data?.source === "not_configured" ? "Live odds are unavailable in this deployment."
    : view === "Positive EV" ? "No prices with positive expected value for this sport."
    : view === "Player props" && !includeProps ? "Select Include player props to load player markets."
    : view === "Player props" ? "No player props for this sport right now. Try another sport or refresh later."
    : "No live quotes for this sport right now. Try another sport or refresh later.";
  return (
    <section>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-[10px] font-bold tracking-[0.17em] text-accent">SHARPSTATS RESEARCH</p>
          <h2 className="font-display text-2xl font-extrabold">Market lab</h2>
          <p className="mt-1.5 text-sm text-muted">Live market consensus, line intelligence and risk-aware pricing.</p>
        </div>
        <div className="flex min-w-0 max-w-full flex-wrap gap-2">
          <select aria-label="Select sport" value={sport} onChange={(event) => { setSport(event.target.value); setData(null); setLoadedAt(null); setBusy(true); }} className="min-w-0 max-w-full rounded-xl border border-control bg-panel px-3 py-2.5 text-xs">
            {sports.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
          <button type="button" onClick={() => void refresh()} aria-busy={busy} disabled={busy} className="flex min-w-0 items-center gap-2 rounded-xl bg-accent-solid px-4 py-2.5 text-xs font-bold text-on-accent disabled:opacity-60">
            <RefreshCw size={14} aria-hidden="true" className={busy ? "motion-safe:animate-spin" : ""} />{busy ? "Scanning…" : "Refresh markets"}
          </button>
        </div>
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Market selections" value={data ? String(data.lineCount) : "—"} note="Best price per selection" icon={<Activity size={17} />} />
        <Metric label="Positive EV" value={data ? String(positiveEv.length) : "—"} note="2+ book consensus required" icon={<Target size={17} />} />
        <Metric label="Arbitrage" value={data ? String(data.arbitrage.length) : "—"} note="Best available prices" icon={<Zap size={17} />} />
        <Metric label="Personal model" value={data?.model.status === "trained" ? `${data.model.sampleSize} bets` : `${data?.model.sampleSize ?? 0}/${data?.model.minimumSampleSize ?? 50}`} note={data?.model.status === "trained" ? "Odds calibration active" : "Settled bets to activate"} icon={<BrainCircuit size={17} />} />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-[1.4fr_0.6fr]">
        <div className="flex items-center gap-3 rounded-2xl border border-accent-border bg-accent-subtle p-4">
          <div className="rounded-xl bg-accent-subtle p-2.5 text-accent"><Sparkles size={18} /></div>
          <div className="min-w-0 flex-1"><p className="text-xs font-semibold">Model transparency</p><p className="mt-1 text-[11px] leading-relaxed text-muted">{modelMessage || "Market probabilities are estimated from multi-book no-vig consensus. EV and Kelly sizes are shown only when the available sample supports them."}</p></div>
          {data?.model.status === "trained" && data.model.brierScore !== null && <div className="hidden text-right sm:block"><p className="text-[9px] text-muted">IN-SAMPLE BRIER</p><p className="mt-1 text-sm font-bold text-accent">{data.model.brierScore.toFixed(3)}</p></div>}
        </div>
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-panel p-4">
          <div><p className="text-[10px] text-muted">PORTFOLIO RISK BUDGET</p><p className="mt-1 font-display text-xl font-bold">{money(risk?.availableRiskBudget ?? 0)}</p><p className="mt-1 text-[10px] text-muted">5% cap less open exposure</p></div>
        </div>
      </div>
      {error && <div className="mb-4"><QueryError message={error} onRetry={() => void refresh()} /></div>}

      <div className="overflow-hidden rounded-2xl border border-line bg-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
          <div className="flex flex-wrap gap-1">
            {views.map((item) => <button type="button" key={item} onClick={() => setView(item)} aria-pressed={view === item} className={`rounded-lg px-3 py-2 text-xs font-semibold ${view === item ? "bg-accent-selected text-accent underline underline-offset-2" : "text-muted hover:text-foreground"}`}>{item}{item === "Positive EV" && positiveEv.length > 0 && <span className="ml-1.5 rounded-sm bg-accent-subtle px-1 text-accent">{positiveEv.length}</span>}</button>)}
          </div>
          <span className="text-[10px] text-muted">{loadedAt ? `Updated ${loadedAt.toLocaleTimeString()}` : "Awaiting market scan"}</span>
        </div>
        {busy && !data ? <p role="status" className="p-8 text-center text-sm text-muted">Scanning markets…</p>
          : !data ? null
          : view === "Arbitrage" ? <ArbitrageTable opportunities={data.arbitrage} />
          : view === "Line movement" ? <MovementTable movements={movements} onRefresh={() => void refresh()} busy={busy} /> :
            <div>
              <div className="flex flex-wrap gap-2 border-b border-line p-3">
                <input aria-label="Search events, players or sportsbooks" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search events, players or sportsbooks" className="min-w-[min(180px,100%)] flex-1 rounded-lg border border-line bg-surface-sunken px-3 py-2 text-xs focus:border-focus" />
                <input aria-label="Filter by date" type="date" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)} className="rounded-lg border border-line bg-surface-sunken px-3 py-2 text-xs text-muted" />
                <select aria-label="Filter market" value={marketFilter} onChange={(event) => setMarketFilter(event.target.value)} className="rounded-lg border border-line bg-surface-sunken px-3 py-2 text-xs"><option value="all">All markets</option>{[...new Set((data?.lines ?? []).map((line) => line.market))].sort().map((market) => <option key={market} value={market}>{marketLabel(market)}</option>)}</select>
                <select aria-label="Filter sportsbook" value={bookFilter} onChange={(event) => setBookFilter(event.target.value)} className="rounded-lg border border-line bg-surface-sunken px-3 py-2 text-xs"><option value="all">All books</option>{availableBooks.map((book) => <option key={book}>{book}</option>)}</select>
                <label className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-[10px] text-muted"><input type="checkbox" checked={includeProps} onChange={(event) => setIncludeProps(event.target.checked)} className="accent-checked" />Include player props</label>
              </div>
              {filteredLines.length ? <MarketTable
                lines={filteredLines}
                showEv={view === "Positive EV" || view === "Player props"}
                allocations={allocations}
              /> : busy ? <p role="status" className="p-8 text-center text-sm text-muted">Scanning markets…</p>
                : availableLines.length && hasFilters ? (
                  <EmptyState text="No quotes match these filters.">
                    <button type="button" onClick={() => { setSearch(""); setDateFilter(""); setMarketFilter("all"); setBookFilter("all"); }} className="mt-2 min-h-8 text-xs underline">Clear filters</button>
                  </EmptyState>
                ) : <EmptyState text={emptyMarket} />}
            </div>}
      </div>
      <div className="mt-4 flex items-start gap-2 text-[10px] leading-relaxed text-muted"><ShieldAlert size={14} className="mt-0.5 shrink-0 text-warning" /><span>Prices, consensus probabilities and Kelly allocations are estimates—not betting advice. Market data can be delayed, incomplete, or unavailable; verify every price with the sportsbook.</span></div>
    </section>
  );
}

function quoteKey(line: ResearchQuote): string {
  return `${line.eventId}|${line.market}|${line.point ?? ""}|${line.outcome}`;
}


function Metric({ label, value, note, icon }: { label: string; value: string; note: string; icon: ReactNode }) {
  return <div className="rounded-2xl border border-line bg-panel p-4"><div className="flex items-center justify-between text-muted"><span className="text-[10px]">{label}</span><span className="text-accent">{icon}</span></div><p className="mt-3 font-display text-2xl font-bold tabular-nums">{value}</p><p className="mt-1 text-[10px] text-muted">{note}</p></div>;
}

function MarketTable({ lines, showEv, allocations }: { lines: Array<ResearchQuote>; showEv: boolean; allocations: Map<string, number> }) {
  return <ScrollTable label="Market quotes"><table className="w-full min-w-[1020px] text-start tabular-nums"><thead><tr className="text-[9px] tracking-wider text-muted"><th className="px-5 py-3">EVENT / PICK</th><th className="px-3 py-3">MARKET</th><th className="px-3 py-3">BEST BOOK</th><th className="px-3 py-3">ODDS</th><th className="px-3 py-3">NO-VIG FAIR</th><th className="px-3 py-3">MODEL P</th>{showEv && <><th className="px-3 py-3">EDGE / EV</th><th className="px-3 py-3">¼ KELLY</th></>}<th className="px-5 py-3">MOVE</th></tr></thead><tbody>{lines.slice(0, 250).map((line) => {
    const edge = line.expectedValue;
    const delta = line.movement;
    return <tr key={quoteKey(line)} className="border-t border-line text-xs">
      <td className="px-5 py-3.5"><p className="font-medium">{line.event}</p><p className="mt-1 text-[10px] text-muted">{line.outcome} · {new Date(line.commenceTime).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}</p></td>
      <td className="px-3 py-3.5"><span className="rounded-md bg-surface-muted px-2 py-1 text-[9px] text-muted">{marketLabel(line.market)}{line.point !== undefined ? ` ${line.point}` : ""}</span></td>
      <td className="px-3 py-3.5">{line.sportsbook}</td><td className="px-3 py-3.5 font-bold text-accent">{line.decimalOdds.toFixed(2)}</td>
      <td className="px-3 py-3.5">{line.fairProbability === null ? <span className="text-muted">Need paired market</span> : <span>{(line.fairProbability * 100).toFixed(1)}% <span className="text-[9px] text-muted">· {line.bookCount} books</span></span>}</td>
      <td className="px-3 py-3.5">{line.calibratedProbability === null ? <span className="text-muted">Need 50+ bets</span> : <span className="text-info">{(line.calibratedProbability * 100).toFixed(1)}%</span>}</td>
      {showEv && <><td className={`px-3 py-3.5 ${edge !== null && edge > 0 ? "text-accent" : "text-muted"}`}>{edge === null || line.bookCount < 2 ? "—" : pct(edge)}</td><td className="px-3 py-3.5 text-muted">{allocations.has(quoteKey(line)) ? money(allocations.get(quoteKey(line))!) : "—"}</td></>}
      <td className="px-3 py-3.5">{delta === null ? <span className="text-muted">Collecting</span> : <span className={delta > 0 ? "text-accent" : delta < 0 ? "text-danger" : "text-muted"}>{delta > 0 ? <ArrowUp className="inline" size={12} /> : delta < 0 ? <ArrowDown className="inline" size={12} /> : null} {delta > 0 ? "+" : ""}{delta.toFixed(2)}</span>}</td>
    </tr>;
  })}</tbody></table></ScrollTable>;
}

function ArbitrageTable({ opportunities }: { opportunities: ResearchData["arbitrage"] }) {
  if (!opportunities.length) { return <EmptyState text="No arbitrage opportunities in the current snapshot. Arbitrage checks require both sides of a market across available books." />; }
  return <div className="space-y-3 p-4">{opportunities.map((item, index) => <div key={`${item.event}-${item.market}-${index}`} className="rounded-xl border border-line bg-surface-sunken p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-semibold">{item.event}</p><p className="mt-1 text-[10px] text-muted">{marketLabel(item.market)}{item.point !== null ? ` · ${item.point}` : ""}</p></div><span className="rounded-lg bg-accent-subtle px-3 py-1.5 text-xs font-bold text-accent">{((1 - item.overround) * 100).toFixed(2)}% theoretical margin</span></div><div className="mt-4 grid gap-2 sm:grid-cols-2">{item.legs.map((leg) => <div key={`${leg.outcome}-${leg.sportsbook}`} className="flex items-center justify-between rounded-lg border border-line p-3 text-xs"><div><p className="font-semibold">{leg.outcome} · {leg.sportsbook}</p><p className="mt-1 text-[10px] text-muted">Suggested split {(leg.stakeFraction * 100).toFixed(1)}%</p></div><p className="font-bold tabular-nums text-accent">{leg.odds.toFixed(2)}</p></div>)}</div><p className="mt-3 text-[10px] text-muted">Theoretical only; excludes limits, price changes, settlement rules, and execution risk.</p></div>)}</div>;
}

function MovementTable({ movements, onRefresh, busy }: { movements: Array<OddsMovement>; onRefresh: () => void; busy: boolean }) {
  if (!movements.length) { return <div className="p-8 text-center"><Clock3 size={22} className="mx-auto text-muted" /><p className="mt-3 text-sm font-semibold">Building your line history</p><p className="mx-auto mt-1 max-w-md text-xs text-muted">Refresh live markets at different times to compare observed prices. Historical snapshots begin after the first scan.</p><button type="button" onClick={onRefresh} aria-busy={busy} disabled={busy} className="mx-auto mt-4 flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs text-accent disabled:opacity-60"><RefreshCw size={13} aria-hidden="true" />{busy ? "Scanning…" : "Take a snapshot"}</button></div>; }
  return <ScrollTable label="Line movement"><table className="w-full min-w-[760px] text-start tabular-nums"><thead><tr className="text-[9px] tracking-wider text-muted"><th className="px-5 py-3">MARKET / PICK</th><th className="px-3 py-3">BOOK</th><th className="px-3 py-3">OPEN</th><th className="px-3 py-3">HIGH</th><th className="px-3 py-3">LATEST</th><th className="px-3 py-3">MOVE</th><th className="px-5 py-3">SAMPLES</th></tr></thead><tbody>{movements.map((item) => { const change = Number(item.latest_odds) - Number(item.opening_odds); return <tr key={`${item.event_id}-${item.market}-${item.point}-${item.outcome}-${item.sportsbook}`} className="border-t border-line text-xs"><td className="px-5 py-3.5"><p>{item.event}</p><p className="mt-1 text-[10px] text-muted">{marketLabel(item.market)} · {item.outcome}</p></td><td className="px-3 py-3.5">{item.sportsbook}</td><td className="px-3 py-3.5">{Number(item.opening_odds).toFixed(2)}</td><td className="px-3 py-3.5">{Number(item.high_odds).toFixed(2)}</td><td className="px-3 py-3.5 font-semibold">{Number(item.latest_odds).toFixed(2)}</td><td className={change >= 0 ? "px-3 py-3.5 text-accent" : "px-3 py-3.5 text-danger"}>{change >= 0 ? "+" : ""}{change.toFixed(2)}</td><td className="px-5 py-3.5 text-muted">{item.observations}</td></tr>; })}</tbody></table></ScrollTable>;
}

function marketLabel(market: string): string {
  if (market.startsWith("player_")) { return market.replace("player_", "").replaceAll('_', " "); }
  if (market === "h2h") { return "Moneyline"; }
  if (market === "spreads") { return "Spread"; }
  if (market === "totals") { return "Total"; }
  return market;
}

function EmptyState({ text, children }: { text: string; children?: ReactNode }) {
  return <div className="px-6 py-14 text-center"><CircleDollarSign size={23} className="mx-auto text-muted" aria-hidden="true" /><p className="mx-auto mt-3 max-w-lg text-xs leading-relaxed text-muted">{text}</p>{children}</div>;
}
