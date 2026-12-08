import { useRefreshInterval } from "../../lib/autoRefresh";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Flame, Repeat, Zap } from "lucide-react";
import { Modal, ModalCloseButton } from "../Modal";
import { QueryError } from "../QueryError";
import { ScrollTable } from "../ScrollTable";
import { api } from "../../lib/api";
import type { BookInfo, MovementData, OddsSport, Selection } from "../../lib/oddsTypes";
import { american, bookShort, lineMoveText, pct, priceLine, signedPct, timeAgo } from "../../lib/oddsFormat";
import { EmptyState, LoadingBlock, Panel, Segmented, thClass } from "../stats/StatsUi";
import { BookTag, MoveIndicator, SignalBadges } from "./OddsUi";

const COLORS = ["var(--color-chart-primary)", "var(--color-chart-2)", "var(--color-chart-3)", "var(--color-chart-4)", "var(--color-chart-5)", "var(--color-chart-6)", "var(--color-chart-7)", "var(--color-chart-8)", "var(--color-chart-9)", "var(--color-chart-10)"];
const STROKES = [undefined, "7 3", "2 3", "8 3 2 3", "10 4", "5 5", "10 3 2 3 2 3", "4 2 1 2", "9 5 1 4", "2 2 2 6"];
const tooltipStyle = { background: "var(--color-panel)", border: "1px solid var(--color-line)", borderRadius: 12, color: "var(--color-foreground)", fontSize: 12 };
const axis = { axisLine: false, tickLine: false, tick: { fill: "var(--color-muted)", fontSize: 10 } };

const RANGE_LABELS: Record<string, string> = { best: "Best price", worst: "Worst price", average: "Market average", fair: "Fair (no-vig)" };

function impliedFromAmerican(value: number): number {
  return value > 0 ? 100 / (value + 100) : Math.abs(value) / (Math.abs(value) + 100);
}

/** Drawer with the price history of one selection across books, plus open / current / peak / low per book. */
export function LineHistoryDrawer({ sport, selection, books, onClose }: { sport: OddsSport; selection: Selection; books: Array<BookInfo>; onClose: () => void }) {
  const history = useQuery({ queryKey: ["odds-history", sport, selection.id], queryFn: () => api.oddsHistory(sport, selection.id), refetchInterval: useRefreshInterval(30_000) });

  const [view, setView] = useState<"books" | "range">("books");
  const live = history.data?.selection ?? selection;
  const range = useMemo(() => {
    const rows = (history.data?.range ?? []).map((point) => ({
      at: point.at,
      label: new Date(point.at).toLocaleString(undefined, { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" }),
      best: Math.round(impliedFromAmerican(point.bestAmerican) * 1000) / 10,
      worst: point.worstAmerican === null ? null : Math.round(impliedFromAmerican(point.worstAmerican) * 1000) / 10,
      average: point.averageImplied === null ? null : Math.round(point.averageImplied * 1000) / 10,
      fair: point.fairProbability === null ? null : Math.round(point.fairProbability * 1000) / 10,
      bestLabel: `${american(point.bestAmerican)} ${bookShort(point.bestBook)}`,
      worstLabel: point.worstAmerican === null ? "—" : `${american(point.worstAmerican)} ${point.worstBook ? bookShort(point.worstBook) : ""}`,
    }));
    const lastRow = rows.at(-1);
    if (lastRow) { rows.push({ ...lastRow, at: new Date().toISOString(), label: "Now" }); }
    return rows;
  }, [history.data]);
  const chart = useMemo(() => {
    const points = history.data?.points ?? [];
    const bookKeys = [...new Set(points.map((point) => point.book))];
    const times = [...new Set(points.map((point) => point.at))].sort();
    const last = new Map<string, number>();
    const rows = times.map((at) => {
      for (const point of points.filter((item) => item.at === at)) { last.set(point.book, Math.round(impliedFromAmerican(point.american) * 1000) / 10); }
      return { at, label: new Date(at).toLocaleString(undefined, { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" }), prices: Object.fromEntries(last) };
    });
    const now = new Date().toISOString();
    const lastRow = rows.at(-1);
    if (lastRow) { rows.push({ ...lastRow, at: now, label: "Now" }); }
    return { rows, bookKeys };
  }, [history.data]);

  return (
    <Modal aria-label={`Line history for ${selection.label}`} onClose={onClose} className="modal-drawer w-full sm:w-[min(100%,720px)] border-s border-line bg-canvas p-4 sm:p-6">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <p className="mb-1 text-[10px] font-bold tracking-[0.17em] text-accent">LINE MOVEMENT</p>
          <h3 className="font-display text-lg font-bold wrap-anywhere">{selection.label}</h3>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted">{selection.marketLabel}<SignalBadges signals={selection.signals} explain={{ title: selection.label, subtitle: selection.marketLabel, validation: selection.validation?.steam, spread: selection.type === "spread" }} /></p>
        </div>
        <ModalCloseButton onClose={onClose} />
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Tile label="Best price" value={live.best ? `${american(live.best.american)} ${bookShort(live.best.book)}` : "—"} />
        <Tile label="Worst price" value={live.worst ? `${american(live.worst.american)} ${bookShort(live.worst.book)}` : "—"} />
        <Tile label="Market average" value={american(live.average?.american)} />
        <Tile label="Fair (no-vig)" value={american(live.fair?.american)} sub={live.fair?.sourceLabel} />
        <Tile label="Fair probability" value={live.fair ? pct(live.fair.probability) : "—"} />
      </div>
      <Panel title="Odds history" subtitle={view === "books" ? "Implied probability by sportsbook (higher = shorter price)" : "Best and worst available price, market average and fair value over time"}
        action={<Segmented label="Chart" value={view} onChange={setView} options={[{ value: "books", label: "By sportsbook" }, { value: "range", label: "Best vs worst" }]} />}>
        {history.isPending ? <LoadingBlock label="Loading odds history…" /> : history.isError && !history.data ? <QueryError message="Couldn’t load odds history." onRetry={() => void history.refetch()} /> : view === "range" ? (range.length < 2 ? (
          <EmptyState>The price range is recorded every time the best price, worst price or fair value changes.</EmptyState>
        ) : (
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={range} margin={{ top: 10, right: 8, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 5" vertical={false} />
                <XAxis dataKey="label" {...axis} dy={8} minTickGap={28} />
                <YAxis {...axis} domain={["auto", "auto"]} tickFormatter={(value: number) => `${value}%`} />
                <Tooltip isAnimationActive={false} contentStyle={tooltipStyle} labelStyle={{ color: "var(--color-secondary)" }}
                  formatter={(value: number, name: string, item: { payload?: { bestLabel?: string; worstLabel?: string } }) => [
                    name === "best" ? `${value}% · ${item.payload?.bestLabel ?? ""}` : name === "worst" ? `${value}% · ${item.payload?.worstLabel ?? ""}` : `${value}%`,
                    RANGE_LABELS[name] ?? name,
                  ]} />
                <Legend formatter={(value: string) => <span className="text-xs text-muted">{RANGE_LABELS[value] ?? value}</span>} />
                <Line dataKey="best" isAnimationActive={false} type="stepAfter" stroke="var(--color-chart-primary)" strokeWidth={2} dot={false} connectNulls />
                <Line dataKey="worst" isAnimationActive={false} type="stepAfter" stroke="var(--color-chart-5)" strokeWidth={2} strokeDasharray={STROKES[1]} dot={false} connectNulls />
                <Line dataKey="average" isAnimationActive={false} type="stepAfter" stroke="var(--color-muted)" strokeWidth={1.5} strokeDasharray={STROKES[2]} dot={false} connectNulls />
                <Line dataKey="fair" isAnimationActive={false} type="stepAfter" stroke="var(--color-chart-3)" strokeWidth={1.5} strokeDasharray={STROKES[3]} dot={false} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )) : chart.rows.length < 2 ? (
          <EmptyState>History starts when SharpStats first sees a price. Changes are recorded on every refresh.</EmptyState>
        ) : (
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart.rows} margin={{ top: 10, right: 8, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 5" vertical={false} />
                <XAxis dataKey="label" {...axis} dy={8} minTickGap={28} />
                <YAxis {...axis} domain={["auto", "auto"]} tickFormatter={(value: number) => `${value}%`} />
                <Tooltip isAnimationActive={false} contentStyle={tooltipStyle} labelStyle={{ color: "var(--color-secondary)" }} formatter={(value: number, name: string) => [`${value}%`, books.find((book) => book.key === name)?.name ?? name]} />
                <Legend formatter={(value: string) => <span className="text-xs text-muted">{bookShort(value)}</span>} />
                {chart.bookKeys.map((book, index) => <Line key={book} name={book} dataKey={`prices.${book}`} isAnimationActive={false} type="stepAfter" stroke={COLORS[index % COLORS.length]} strokeWidth={2} strokeDasharray={STROKES[index % STROKES.length]} dot={false} connectNulls />)}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
        {history.data && (view === "range" ? range.length >= 2 && (
          <HistoryValues
            columns={[RANGE_LABELS.best, RANGE_LABELS.worst, RANGE_LABELS.average, RANGE_LABELS.fair]}
            rows={range.map((row) => ({
              at: row.at, time: row.label,
              values: [
                `${row.best}% · ${row.bestLabel}`, row.worst === null ? "—" : `${row.worst}% · ${row.worstLabel}`,
                historyPercent(row.average), historyPercent(row.fair),
              ],
            }))}
          />
        ) : chart.rows.length >= 2 && (
          <HistoryValues
            columns={chart.bookKeys.map((book) => books.find((item) => item.key === book)?.name ?? bookShort(book))}
            rows={chart.rows.map(({ at, label, prices }) => ({ at, time: label, values: chart.bookKeys.map((book) => historyPercent(prices[book])) }))}
          />
        ))}
      </Panel>
      <div className="mt-4">
        <Panel title="Price movement by sportsbook" flush>
          <ScrollTable label="Price movement by sportsbook">
            <table className="w-full min-w-[620px] text-left">
              <thead><tr className={thClass}><th className="px-4 py-3">BOOK</th><th className="px-3 py-3 text-right">OPEN</th><th className="px-3 py-3 text-right">CURRENT</th><th className="px-3 py-3 text-right">PEAK</th><th className="px-3 py-3 text-right">LOWEST</th><th className="px-3 py-3 text-right">MOVE</th><th className="px-4 py-3 text-right">CHANGED</th></tr></thead>
              <tbody>
                {live.books.map((price) => (
                  <tr key={price.book} className="border-t border-line text-xs">
                    <td className="px-4 py-2.5"><BookTag book={price.book} books={books} /></td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-secondary">{price.open ? `${price.open.point !== null ? `${priceLine(selection, { point: price.open.point })} ` : ""}${american(price.open.american)}` : "—"}</td>
                    <td className={`px-3 py-2.5 text-right tabular-nums font-semibold ${price.isBest ? "text-accent" : "text-foreground"}`}>{priceLine(selection, price)} {american(price.american)}{price.isBest && <span className="block text-xs font-medium">Best price</span>}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-secondary">{american(price.high)}{price.highPoint !== null && price.lowPoint !== null && price.highPoint !== price.lowPoint ? <span className="ml-1 text-[10px] text-muted">({price.lowPoint}–{price.highPoint})</span> : null}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-secondary">{american(price.low)}</td>
                    <td className="px-3 py-2.5 text-right"><span className="flex flex-col items-end"><span className="text-[10px] text-muted">{lineMoveText(selection, price)}</span><MoveIndicator value={price.probabilityMove} points={price.pointMove} /></span></td>
                    <td className="px-4 py-2.5 text-right text-muted">{price.lastChangeAt ? timeAgo(price.lastChangeAt) : "Unchanged"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
        </Panel>
      </div>
      <p className="mt-3 text-[10px] text-muted">Opening prices are the provider&apos;s opener where published (DraftKings via ESPN), otherwise the first price SharpStats recorded.</p>
    </Modal>
  );
}

function historyPercent(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : `${value}%`;
}

function HistoryValues({ columns, rows }: { columns: Array<string>; rows: Array<{ at: string; time: string; values: Array<string> }> }) {
  return <details className="mt-3 text-xs">
    <summary className="cursor-pointer rounded-md px-2 py-2 font-semibold text-accent">View chart data</summary>
    <ScrollTable label="Historical implied probabilities">
      <table className="w-full text-left tabular-nums">
        <caption className="sr-only">Historical implied probabilities</caption>
        <thead><tr className={thClass}>
          <th scope="col" className="px-2 py-2">Time</th>
          {columns.map((label, index) => <th key={index} scope="col" className="whitespace-nowrap px-2 py-2">{label}</th>)}
        </tr></thead>
        <tbody>{rows.map((row) => <tr key={row.at} className="border-t border-line">
          <th scope="row" className="whitespace-nowrap px-2 py-2 font-medium">{row.time}</th>
          {row.values.map((value, index) => <td key={index} className="whitespace-nowrap px-2 py-2">{value}</td>)}
        </tr>)}</tbody>
      </table>
    </ScrollTable>
  </details>;
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface-inset p-3">
      <p className="text-[10px] uppercase tracking-wider text-muted">{label}</p>
      <p className="mt-1 font-display text-base font-bold wrap-anywhere tabular-nums text-foreground">{value}</p>
      {sub && <p className="mt-0.5 wrap-anywhere text-[10px] text-muted" title={sub}>{sub}</p>}
    </div>
  );
}

/** Movement tab: biggest movers since open, steam and sharp flags, and the live movement feed. */
export function MovementView({ data, books, onOpen, loading }: { data: MovementData | undefined; books: Array<BookInfo>; onOpen: (selectionId: string) => void; loading: boolean }) {
  if (loading && !data) { return <LoadingBlock label="Loading line movement…" />; }
  if (!data) { return <Panel><EmptyState>Line movement is unavailable right now.</EmptyState></Panel>; }
  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Steam moves" subtitle="3+ books moving the same side within 10 minutes" className="xl:col-span-1">
          <SignalList rows={data.steam} icon={<Flame size={13} className="text-caution" />} empty="No steam moves in the current window." onOpen={onOpen} />
        </Panel>
        <Panel title="Sharp money tracker" subtitle={data.sharpReference ? `Moves led by ${books.find((book) => book.key === data.sharpReference)?.name ?? data.sharpReference}, the sharp reference market` : "Compares movement against a reference sportsbook"}>
          <SignalList rows={data.sharp} icon={<Zap size={13} className="text-special" />} empty={data.sharpReference ? "No sharp-led moves in the current window." : "This feed has no reference sportsbook prices for comparison."} onOpen={onOpen} />
        </Panel>
        <Panel title="Reverse line movement" subtitle="Estimated: lines moving toward the underdog or under since open">
          <SignalList rows={data.reverse} icon={<Repeat size={13} className="text-info" />} empty="No reverse line movement since the opening numbers." onOpen={onOpen} />
          <p className="mt-3 text-[10px] leading-relaxed text-muted">The odds providers don&apos;t publish public ticket or handle percentages, so SharpStats treats the favorite and the over as the public side, which is where recreational money usually goes. A move of 2.5%+ implied (about a point) toward the other side, backed by most books, is flagged. Big moves can also come from injury or lineup news, so check the news before acting on one.</p>
        </Panel>
      </div>
      <Panel title="Biggest movers since open" subtitle="Average implied-probability change across books" flush>
        {!data.movers.length ? <EmptyState>No significant moves since the opening numbers.</EmptyState> : (
          <ScrollTable label="Biggest movers since open">
            <table className="w-full min-w-[640px] text-left">
              <thead><tr className={thClass}><th className="px-4 py-3">SELECTION</th><th className="px-3 py-3">GAME</th><th className="px-3 py-3 text-right">MOVE</th><th className="px-3 py-3 text-right">POINTS</th><th className="px-4 py-3 text-right">BEST NOW</th></tr></thead>
              <tbody>
                {data.movers.map((row) => (
                  <tr key={row.selectionId} className="border-t border-line text-xs">
                    <td className="px-4 py-2.5"><button type="button" onClick={() => onOpen(row.selectionId)} className="text-left font-medium text-foreground hover:text-accent">{row.label}</button><span className="ml-2 text-[10px] text-muted">{row.marketLabel}</span> <SignalBadges signals={row.signals} explain={{ title: row.label, subtitle: `${row.marketLabel} · ${row.game}`, validation: row.validation }} /></td>
                    <td className="px-3 py-2.5 text-muted">{row.game}</td>
                    <td className="px-3 py-2.5 text-right"><MoveIndicator value={row.probabilityMove} /></td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-secondary">{row.pointMove ? `${row.pointMove > 0 ? "+" : ""}${Math.round(row.pointMove * 10) / 10}` : "—"}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-accent">{row.best ? `${american(row.best.american)} ${bookShort(row.best.book)}` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
        )}
      </Panel>
      <Panel title="Live movement feed" subtitle="Every price change recorded in the last 24 hours" flush>
        {!data.movements.length ? <EmptyState>No price changes recorded yet. Moves appear here as soon as a book changes a number.</EmptyState> : (
          <ScrollTable label="Recent price changes" className="max-h-[520px] overflow-y-auto">
            <table className="w-full min-w-[720px] text-left">
              <thead className="sticky top-0 bg-panel"><tr className={thClass}><th className="px-4 py-3">TIME</th><th className="px-3 py-3">SELECTION</th><th className="px-3 py-3">BOOK</th><th className="px-3 py-3 text-right">FROM</th><th className="px-3 py-3 text-right">TO</th><th className="px-4 py-3 text-right">IMPLIED Δ</th></tr></thead>
              <tbody>
                {data.movements.map((move, index) => (
                  <tr key={`${move.sideId}-${move.book}-${move.movedAt}-${index}`} className="border-t border-line text-xs">
                    <td className="whitespace-nowrap px-4 py-2 text-muted">{timeAgo(move.movedAt)}</td>
                    <td className="px-3 py-2"><button type="button" onClick={() => onOpen(move.sideId)} className="text-left text-foreground hover:text-accent">{move.label}</button><span className="block text-[10px] text-muted">{move.game}</span></td>
                    <td className="px-3 py-2"><BookTag book={move.book} books={books} compact /></td>
                    <td className="px-3 py-2 text-right tabular-nums text-secondary">{move.fromPoint !== null ? `${move.fromPoint} ` : ""}{american(move.fromAmerican)}</td>
                    <td className="px-3 py-2 text-right tabular-nums font-semibold text-foreground">{move.toPoint !== null ? `${move.toPoint} ` : ""}{american(move.toAmerican)}</td>
                    <td className={`px-4 py-2 text-right tabular-nums ${move.direction > 0 ? "text-accent" : "text-danger"}`}>{signedPct(move.probabilityDelta)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
        )}
      </Panel>
    </div>
  );
}

function SignalList({ rows, icon, empty, onOpen }: { rows: MovementData["steam"]; icon: ReactNode; empty: string; onOpen: (id: string) => void }) {
  if (!rows.length) { return <p className="py-4 text-xs text-muted">{empty}</p>; }
  return (
    <ul className="space-y-2">
      {rows.slice(0, 12).map((row) => (
        <li key={row.selectionId}>
          <button type="button" onClick={() => onOpen(row.selectionId)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-surface-inset px-3 py-2 text-left hover:border-accent-border">
            <span className="min-w-0"><span className="flex items-center gap-1.5 wrap-anywhere text-xs text-foreground">{icon}{row.label}</span><span className="block wrap-anywhere text-[10px] text-muted">{row.marketLabel} · {row.game}</span></span>
            <span className="shrink-0 text-xs font-semibold text-accent">{row.best ? american(row.best.american) : "—"}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
