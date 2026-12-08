import { ScrollTable } from "../ScrollTable";
import { useMemo, useState } from "react";
import { Scale, ShieldCheck } from "lucide-react";
import type { ArbitrageData, BookInfo, EvData, EvTier } from "../../lib/oddsTypes";
import { american, money, pct, recommendedStake, signedPct, startTime, timeAgo } from "../../lib/oddsFormat";
import { EmptyState, inputClass, LoadingBlock, Panel, Segmented, thClass } from "../stats/StatsUi";
import { bookName, BookTag, ConfidenceBadge, LiveDot, Notice, RiskBadge, SignalBadges, TierBadge } from "./OddsUi";

function KeyNotice({ keyless }: { keyless: boolean }) {
  if (!keyless) { return null; }
  return <Notice tone="warn">Expected value and arbitrage need prices from several sportsbooks. The current source has limited coverage. Check the Market board for available lines.</Notice>;
}

export function EvScanner({ data, books, loading, keyless, onOpen }: { data: EvData | undefined; books: Array<BookInfo>; loading: boolean; keyless: boolean; onOpen: (selectionId: string) => void }) {
  const [tier, setTier] = useState<EvTier | "all">("all");
  const [minEv, setMinEv] = useState("0.5");
  const rows = useMemo(() => (data?.rows ?? []).filter((row) => (tier === "all" || row.tier === tier) && row.ev * 100 >= (Number(minEv) || 0)), [data, minEv, tier]);
  if (loading && !data) { return <LoadingBlock label="Scanning for positive expected value…" />; }
  const counts: Record<EvTier, number> = { positive: 0, strong: 0, elite: 0 };
  for (const row of data?.rows ?? []) { counts[row.tier] += 1; }
  return (
    <div className="space-y-4">
      <KeyNotice keyless={keyless} />
      <div className="grid gap-3 sm:grid-cols-3">
        {(["positive", "strong", "elite"] as Array<EvTier>).map((key) => (
          <button key={key} type="button" onClick={() => setTier(tier === key ? "all" : key)} className={`rounded-xl border p-4 text-start ${tier === key ? "border-selection-edge bg-accent-subtle" : "border-line bg-panel"}`}>
            <TierBadge tier={key} />
            <p className="mt-2 font-display text-2xl font-bold">{counts[key]}</p>
            <p className="text-[10px] text-muted">{key === "positive" ? "0.5% – 3% EV" : key === "strong" ? "3% – 6% EV" : "6%+ EV"}</p>
          </button>
        ))}
      </div>
      <Panel title="Positive EV scanner" subtitle="Each price vs the no-vig fair probability (sharp reference first, then consensus)" flush
        action={<label className="flex items-center gap-2 text-[11px] text-muted">Min EV %<input aria-label="Minimum EV percent" type="number" step="0.5" min="0" value={minEv} onChange={(event) => setMinEv(event.target.value)} className={`${inputClass} w-20`} /></label>}>
        {!rows.length ? <EmptyState>{keyless ? "EV scanning activates with multi-book prices." : "No prices currently beat the fair line at this threshold."}</EmptyState> : (
          <ScrollTable label="Positive EV selections">
            <table className="w-full min-w-[1360px] text-start">
              <thead><tr className={thClass}>
                <th className="px-4 py-3">SELECTION</th><th className="px-3 py-3">GAME</th><th className="px-3 py-3">BOOK</th><th className="px-3 py-3 text-end">ODDS</th>
                <th className="px-3 py-3 text-end">IMPLIED</th><th className="px-3 py-3 text-end">NO-VIG</th><th className="px-3 py-3 text-end">FAIR ODDS</th>
                <th className="px-3 py-3 text-end">EV</th><th className="px-3 py-3 text-end">EDGE</th><th className="px-3 py-3 text-end">KELLY</th><th className="px-3 py-3 text-end">STAKE</th>
                <th className="px-3 py-3" title="0-100: sharp reference, book agreement, price freshness, odds length">CONFIDENCE</th><th className="px-3 py-3">RISK</th><th className="px-4 py-3">RATING</th>
              </tr></thead>
              <tbody>
                {rows.map((row) => {
                  const stake = recommendedStake(row.kelly, data?.sizing);
                  return (
                    <tr key={`${row.selectionId}|${row.book}`} className="border-t border-line text-xs">
                      <td className="px-4 py-2.5"><button type="button" onClick={() => onOpen(row.selectionId)} className="text-start font-medium text-foreground hover:text-accent">{row.label}</button><span className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted">{row.marketLabel}<SignalBadges signals={row.signals} /></span></td>
                      <td className="px-3 py-2.5"><span className="block max-w-[200px] wrap-anywhere text-secondary">{row.game}</span><span className="flex items-center gap-1.5 text-[10px] text-muted">{row.commenceTime ? startTime(row.commenceTime) : ""}<LiveDot live={row.status === "live"} /></span></td>
                      <td className="px-3 py-2.5"><BookTag book={row.book} books={books} /></td>
                      <td className={`px-3 py-2.5 text-end tabular-nums font-semibold ${row.bestPrice ? "text-accent" : "text-foreground"}`}>{american(row.american)}</td>
                      <td className="px-3 py-2.5 text-end tabular-nums text-secondary">{pct(row.implied)}</td>
                      <td className="px-3 py-2.5 text-end tabular-nums text-secondary" title={row.fairSource}>{pct(row.noVigProbability)}</td>
                      <td className="px-3 py-2.5 text-end tabular-nums text-secondary">{american(row.fairAmerican)}</td>
                      <td className="px-3 py-2.5 text-end tabular-nums font-semibold text-accent">{signedPct(row.ev, 2)}</td>
                      <td className="px-3 py-2.5 text-end tabular-nums text-secondary">{signedPct(row.edge)}</td>
                      <td className="px-3 py-2.5 text-end tabular-nums text-secondary">{data ? pct(Math.min(data.sizing.maxStakeFraction, row.kelly * data.sizing.kellyMultiplier), 2) : "—"}</td>
                      <td className="px-3 py-2.5 text-end tabular-nums text-foreground">{stake ? money(stake) : "—"}</td>
                      <td className="px-3 py-2.5"><ConfidenceBadge confidence={row.confidence} /></td>
                      <td className="px-3 py-2.5"><RiskBadge risk={row.risk} /></td>
                      <td className="px-4 py-2.5"><TierBadge tier={row.tier} explain={{ title: row.label, subtitle: `${row.marketLabel} · ${row.game}`, book: row.book, american: row.american, decimal: row.decimal, fairProbability: row.noVigProbability, fairSource: row.fairSource, ev: row.ev, validation: row.validation }} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollTable>
        )}
      </Panel>
      {Boolean(data?.history.length) && (
        <Panel title="EV history" subtitle="Edges detected in the last 24 hours and how long they lasted" flush>
          <ScrollTable label="EV history" className="max-h-[360px]">
            <table className="w-full min-w-[620px] text-start">
              <thead className="sticky top-0 bg-panel"><tr className={thClass}><th className="px-4 py-3">SELECTION</th><th className="px-3 py-3">BOOK</th><th className="px-3 py-3 text-end">PRICE</th><th className="px-3 py-3 text-end">PEAK EV</th><th className="px-3 py-3 text-end">FIRST SEEN</th><th className="px-4 py-3 text-end">LASTED</th></tr></thead>
              <tbody>
                {data!.history.map((row) => (
                  <tr key={`${row.sideId}-${row.book}-${row.american}-${row.firstSeenAt}`} className="border-t border-line text-xs">
                    <td className="px-4 py-2 text-foreground">{row.label}</td>
                    <td className="px-3 py-2"><BookTag book={row.book} books={books} compact /></td>
                    <td className="px-3 py-2 text-end tabular-nums">{american(row.american)}</td>
                    <td className="px-3 py-2 text-end tabular-nums text-accent">{signedPct(row.peakEv, 2)}</td>
                    <td className="px-3 py-2 text-end text-muted">{timeAgo(row.firstSeenAt)}</td>
                    <td className="px-4 py-2 text-end text-muted">{row.closedAt ? duration(row.durationSeconds) : <span className="text-accent">Active</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
        </Panel>
      )}
    </div>
  );
}

function duration(seconds: number): string {
  if (seconds < 60) { return `${seconds}s`; }
  if (seconds < 3600) { return `${Math.round(seconds / 60)}m`; }
  return `${(seconds / 3600).toFixed(1)}h`;
}

const RATING_STYLE = { strong: "bg-accent-solid text-on-accent", solid: "bg-accent-subtle text-accent", thin: "bg-warning-subtle text-warning" } as const;

export function ArbitrageScanner({ data, books, loading, keyless, total, onTotal, onOpen }: { data: ArbitrageData | undefined; books: Array<BookInfo>; loading: boolean; keyless: boolean; total: number; onTotal: (value: number) => void; onOpen: (selectionId: string) => void }) {
  const [view, setView] = useState<"open" | "closed">("open");
  if (loading && !data) { return <LoadingBlock label="Scanning every sportsbook for arbitrage…" />; }
  const opportunities = data?.opportunities ?? [];
  return (
    <div className="space-y-4">
      <KeyNotice keyless={keyless} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Arbitrage view" value={view} onChange={setView} options={[{ value: "open", label: `Open (${opportunities.length})` }, { value: "closed", label: `Recently closed (${data?.recentlyClosed.length ?? 0})` }]} />
        <label className="flex items-center gap-2 text-[11px] text-muted">Total stake ($)
          <input aria-label="Total arbitrage stake" type="number" min="1" step="10" value={total} onChange={(event) => onTotal(Math.max(1, Number(event.target.value) || 100))} className={`${inputClass} w-28`} />
        </label>
      </div>
      {view === "open" ? (
        !opportunities.length ? <Panel><EmptyState>{keyless ? "Arbitrage scanning activates with multi-book prices." : "No arbitrage across connected sportsbooks right now. The scanner re-checks on every refresh."}</EmptyState></Panel> : (
          <div className="grid gap-4 lg:grid-cols-2">
            {opportunities.map((item) => (
              <section key={item.id} className="rounded-2xl border border-line bg-panel p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-semibold"><Scale size={15} className="text-warning" />{item.marketLabel}{item.participant ? ` · ${item.participant}` : ""}</p>
                    <p className="mt-1 wrap-anywhere text-[11px] text-muted">{item.game}{item.commenceTime ? ` · ${startTime(item.commenceTime)}` : ""}</p>
                  </div>
                  <div className="text-end">
                    <p className="font-display text-2xl font-bold text-accent">{pct(item.profitPct, 2)}</p>
                    <span className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase ${RATING_STYLE[item.rating]}`}>{item.rating}</span>
                  </div>
                </div>
                <div className="mt-4 space-y-2">
                  {item.legs.map((leg, index) => (
                    <button key={leg.selectionId} type="button" onClick={() => onOpen(leg.selectionId)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-line bg-surface-inset px-3 py-2.5 text-start text-xs hover:border-accent-border lg:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
                      <span className="min-w-0"><span className="block wrap-anywhere font-medium text-foreground">{leg.label}</span><span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-muted"><BookTag book={leg.book} books={books} compact /><span className="wrap-anywhere">{bookName(books, leg.book)}</span></span></span>
                      <span className="text-end font-semibold tabular-nums text-accent">{american(leg.american)}</span>
                      <span className="col-span-2 flex justify-between gap-4 text-[11px] text-muted lg:col-span-1 lg:block lg:text-end"><span className="lg:block">Stake</span><span className="font-semibold text-foreground">{money(item.stakes[index]?.stake ?? 0)}</span></span>
                      <span className="col-span-2 flex justify-between gap-4 text-[11px] text-muted lg:col-span-1 lg:block lg:text-end"><span className="lg:block">Returns</span><span className="text-foreground">{money(item.stakes[index]?.payout ?? 0)}</span></span>
                    </button>
                  ))}
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-[11px]">
                  <div className="rounded-lg border border-line p-2.5"><p className="text-muted">Guaranteed return</p><p className="mt-1 wrap-anywhere font-semibold text-foreground">{money(total * (1 + item.profitPct))}</p></div>
                  <div className="rounded-lg border border-line p-2.5"><p className="text-muted">Profit</p><p className="mt-1 wrap-anywhere font-semibold text-accent">{money(item.guaranteedProfit)}</p></div>
                  <div className="rounded-lg border border-line p-2.5"><p className="text-muted">Books needed</p><p className="mt-1 wrap-anywhere font-semibold text-foreground">{item.books.length}</p></div>
                </div>
                <p className="mt-3 flex items-center gap-1.5 text-[10px] text-muted"><ShieldCheck size={12} />Open {timeAgo(item.firstSeenAt)} · oldest leg updated {timeAgo(item.oldestLegAt)} · confirm both prices before placing</p>
              </section>
            ))}
          </div>
        )
      ) : (
        <Panel title="Recently closed arbitrage" subtitle="Windows that existed in the last 24 hours" flush>
          {!data?.recentlyClosed.length ? <EmptyState>No arbitrage windows closed in the last 24 hours.</EmptyState> : (
            <ScrollTable label="Recently closed arbitrage">
              <table className="w-full min-w-[560px] text-start">
                <thead><tr className={thClass}><th className="px-4 py-3">MARKET</th><th className="px-3 py-3">BOOKS</th><th className="px-3 py-3 text-end">PEAK PROFIT</th><th className="px-3 py-3 text-end">CLOSED</th><th className="px-4 py-3 text-end">LASTED</th></tr></thead>
                <tbody>
                  {data.recentlyClosed.map((row) => (
                    <tr key={row.signature} className="border-t border-line text-xs">
                      <td className="px-4 py-2 text-foreground">{row.market}{row.participant ? ` · ${row.participant}` : ""}</td>
                      <td className="px-3 py-2"><span className="flex gap-1">{row.books.map((book) => <BookTag key={book} book={book} books={books} compact />)}</span></td>
                      <td className="px-3 py-2 text-end tabular-nums text-accent">{pct(row.peakProfitPct, 2)}</td>
                      <td className="px-3 py-2 text-end text-muted">{timeAgo(row.closedAt)}</td>
                      <td className="px-4 py-2 text-end text-muted">{duration(row.durationSeconds)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollTable>
          )}
        </Panel>
      )}
    </div>
  );
}
