import { ScrollTable } from "../ScrollTable";
import { Fragment, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Star } from "lucide-react";
import type { BookInfo, HitRateWindow, OddsFavorite, PropRow, PropsData, PropSide } from "../../lib/oddsTypes";
import { american, bookShort, signedPct, startTime } from "../../lib/oddsFormat";
import { Avatar, EmptyState, inputClass, LoadingBlock, Panel, thClass } from "../stats/StatsUi";
import { BookTag, LiveDot, Notice, SignalBadges, TierBadge } from "./OddsUi";

export interface PropFilterState { gameId: string; market: string; player: string; team: string; book: string; date: string; type: "" | "ou" | "yes"; favoritesOnly: boolean }
export const EMPTY_PROP_FILTERS: PropFilterState = { gameId: "", market: "", player: "", team: "", book: "", date: "", type: "", favoritesOnly: false };

function Rate({ window: value }: { window: HitRateWindow | undefined }) {
  if (!value || value.rate === null) { return <span className="text-muted">—</span>; }
  const tone = value.rate >= 0.7 ? "text-accent" : value.rate >= 0.5 ? "text-secondary" : value.rate >= 0.3 ? "text-warning" : "text-danger";
  return <span className={`tabular-nums ${tone}`} title={`${value.hits}/${value.games} games over the line`}>{Math.round(value.rate * 100)}%<span className="ms-1 text-[9px] text-muted">{value.hits}/{value.games}</span></span>;
}

function Side({ side, books }: { side: PropRow["over"]; books: Array<BookInfo> }) {
  if (!side) { return <span className="text-muted">—</span>; }
  const best = side.best;
  const dfs = side.books.filter((price) => !price.priced);
  return (
    <span className="flex flex-col items-end gap-0.5">
      <span className="font-semibold tabular-nums text-accent">{best ? american(best.american) : "—"}{best && <span className="ms-1 text-[9px] font-normal text-muted">{bookShort(best.book)}</span>}</span>
      {side.ev !== null && <span className={`text-[10px] tabular-nums ${side.ev > 0 ? "text-accent" : "text-muted"}`}>EV {signedPct(side.ev)}</span>}
      {dfs.length > 0 && <span className="text-[9px] text-info" title={dfs.map((price) => books.find((book) => book.key === price.book)?.name).join(", ")}>{dfs.map((price) => `${bookShort(price.book)} ${price.point ?? ""}`).join(" · ")}</span>}
    </span>
  );
}

function RecentGames({ values, line }: { values: Array<number>; line: number | null }) {
  if (!values.length) { return <p className="text-xs text-muted">No matching game log for this player.</p>; }
  const max = Math.max(...values, line ?? 0, 1);

  return (
    <figure>
      <figcaption className="mb-2 text-xs text-muted">
        <span className="font-semibold">Last {values.length} games, newest first</span>
        {line !== null && <span className="block">Line {line} · &gt; above · = at · &lt; below</span>}
      </figcaption>
      <ol className="flex min-h-24 items-end gap-1.5">
        {values.map((value, index) => {
          const position = line === null ? undefined : value > line ? "above" : value === line ? "at" : "below";
          const marker = position === "above" ? ">" : position === "at" ? "=" : position === "below" ? "<" : "";
          const tone = position === "above" ? "bg-positive" : position === "below" ? "bg-danger" : "bg-muted";
          return (
            <li key={index} className="flex flex-1 flex-col items-center justify-end gap-1">
              <span className="text-xs tabular-nums text-foreground"><span aria-hidden="true">{marker}</span>{value}{position && <span className="sr-only">, {position} line</span>}</span>
              <span aria-hidden="true" className={`w-full rounded-t ${tone}`} style={{ height: `${Math.max(4, (value / max) * 64)}px` }} />
            </li>
          );
        })}
      </ol>
    </figure>
  );
}

export function PropResearch({ data, loading, filters, onFilters, books, favorites, onFavorite, onOpen }: {
  data: PropsData | undefined;
  loading: boolean;
  filters: PropFilterState;
  onFilters: (value: PropFilterState) => void;
  books: Array<BookInfo>;
  favorites: Array<OddsFavorite>;
  onFavorite: (row: PropRow, enabled: boolean) => void;
  onOpen: (selectionId: string) => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [limit, setLimit] = useState(80);
  const favoriteKeys = useMemo(() => new Set(favorites.filter((item) => item.kind === "prop").map((item) => item.itemKey)), [favorites]);
  const rows = useMemo(() => (data?.rows ?? []).filter((row) => !filters.favoritesOnly || favoriteKeys.has(row.id)), [data, favoriteKeys, filters.favoritesOnly]);
  const set = (patch: Partial<PropFilterState>) => onFilters({ ...filters, ...patch });

  return (
    <div className="space-y-4">
      {data?.requiresApiKey && <Notice tone="warn">The current odds source does not provide player prop prices. Game prices are available on the Market board.</Notice>}
      {data?.status.lastError && !data.requiresApiKey && <Notice tone="error">The odds provider couldn’t refresh player props. Available prices may be older than usual.</Notice>}
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Prop market" value={filters.market || data?.market || ""} onChange={(event) => set({ market: event.target.value })} className={inputClass}>
          {(data?.markets ?? []).map((market) => <option key={market.key} value={market.key} disabled={!market.available}>{market.label}{market.available ? "" : " — not offered"}</option>)}
        </select>
        <select aria-label="Game" value={filters.gameId} onChange={(event) => set({ gameId: event.target.value })} className={inputClass}>
          <option value="">All games (next 36h)</option>
          {(data?.games ?? []).map((game) => <option key={game.id} value={game.id}>{game.label}</option>)}
        </select>
        <input aria-label="Player" value={filters.player} onChange={(event) => set({ player: event.target.value })} placeholder="Player" className={`${inputClass} w-32`} />
        <input aria-label="Team" value={filters.team} onChange={(event) => set({ team: event.target.value })} placeholder="Team" className={`${inputClass} w-28`} />
        <select aria-label="Sportsbook" value={filters.book} onChange={(event) => set({ book: event.target.value })} className={inputClass}>
          <option value="">All sportsbooks</option>
          {books.filter((book) => !book.retired && book.kind !== "reference").map((book) => <option key={book.key} value={book.key}>{book.name}</option>)}
        </select>
        <input aria-label="Date" type="date" value={filters.date} onChange={(event) => set({ date: event.target.value })} className={`${inputClass} text-muted`} />
        <select aria-label="Prop type" value={filters.type} onChange={(event) => set({ type: event.target.value as PropFilterState["type"] })} className={inputClass}>
          <option value="">All prop types</option><option value="ou">Over / Under</option><option value="yes">Yes / No (TD, double-double…)</option>
        </select>
        <button type="button" aria-pressed={filters.favoritesOnly} onClick={() => set({ favoritesOnly: !filters.favoritesOnly })} className={`flex items-center gap-1 rounded-lg border px-3 py-2 text-[11px] ${filters.favoritesOnly ? "border-selection-edge bg-accent-subtle text-accent" : "border-line text-muted hover:text-foreground"}`}><Star size={11} className={filters.favoritesOnly ? "fill-current" : ""} />Favorite props</button>
      </div>
      {loading && !data ? <LoadingBlock label="Loading prop lines and hit rates…" /> : (
        <Panel title="Player prop screener" subtitle={data ? `${rows.length} props · hit rates vs the current line for the first ${data.research.limit} rows (${data.research.researched} matched to game logs)` : undefined} flush>
          {!rows.length ? <EmptyState>{data?.requiresApiKey ? "No player props from the current odds source." : "No props posted for these filters yet."}</EmptyState> : (
            <ScrollTable label="Player props">
              <table className="w-full min-w-[1360px] text-start">
                <thead><tr className={thClass}>
                  <th className="w-8 px-3 py-3" /><th className="px-3 py-3">PLAYER</th><th className="px-3 py-3">MARKET</th><th className="px-3 py-3 text-end">LINE</th>
                  <th className="px-3 py-3 text-end">OVER</th><th className="px-3 py-3 text-end">UNDER</th><th className="px-3 py-3 text-end">LINE MOVE</th>
                  <th className="px-3 py-3 text-end">L5</th><th className="px-3 py-3 text-end">L10</th><th className="px-3 py-3 text-end">SEASON</th>
                  <th className="px-3 py-3 text-end">HOME</th><th className="px-3 py-3 text-end">AWAY</th><th className="px-3 py-3 text-end">VS OPP</th><th className="px-3 py-3 text-end">AVG L10</th><th className="px-4 py-3" />
                </tr></thead>
                <tbody>
                  {rows.slice(0, limit).map((row) => {
                    const isOpen = expanded === row.id;
                    const favorite = favoriteKeys.has(row.id);
                    return (
                      <Fragment key={row.id}>
                        <tr className="border-t border-line text-xs hover:bg-surface-hover">
                          <td className="px-3 py-2.5"><button type="button" aria-label={isOpen ? "Collapse" : "Expand"} aria-expanded={isOpen} onClick={() => setExpanded(isOpen ? null : row.id)} className="text-muted hover:text-foreground">{isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} className="rtl:-scale-x-100" />}</button></td>
                          <td className="px-3 py-2.5">
                            <span className="flex items-center gap-2.5">
                              <Avatar src={row.research?.headshot} name={row.player} size={28} />
                              <span className="min-w-0">
                                <span className="block wrap-anywhere font-medium text-foreground">{row.player}</span>
                                <span className="flex items-center gap-1.5 wrap-anywhere text-[10px] text-muted">{row.research ? `${row.research.team}${row.research.opponent ? ` vs ${row.research.opponent}` : ""} · ` : ""}{row.commenceTime ? startTime(row.commenceTime) : row.game}<LiveDot live={row.status === "live"} /></span>
                              </span>
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-secondary"><span className="flex items-center gap-1.5">{row.marketLabel}<PropBadges row={row} /></span></td>
                          <td className="px-3 py-2.5 text-end font-semibold tabular-nums text-foreground">{row.type === "prop_yes" ? "Yes" : row.line ?? "—"}</td>
                          <td className="px-3 py-2.5 text-end"><Side side={row.over} books={books} /></td>
                          <td className="px-3 py-2.5 text-end"><Side side={row.under} books={books} /></td>
                          <td className="px-3 py-2.5 text-end tabular-nums text-secondary">{row.openLine !== null && row.lineMove ? <span className={row.lineMove > 0 ? "text-accent" : "text-danger"}>{row.openLine} → {row.line}</span> : <span className="text-muted">{row.openLine !== null ? "No move" : "—"}</span>}</td>
                          <td className="px-3 py-2.5 text-end"><Rate window={row.research?.l5} /></td>
                          <td className="px-3 py-2.5 text-end"><Rate window={row.research?.l10} /></td>
                          <td className="px-3 py-2.5 text-end"><Rate window={row.research?.season} /></td>
                          <td className="px-3 py-2.5 text-end"><Rate window={row.research?.home} /></td>
                          <td className="px-3 py-2.5 text-end"><Rate window={row.research?.away} /></td>
                          <td className="px-3 py-2.5 text-end"><Rate window={row.research?.vsOpponent} /></td>
                          <td className="px-3 py-2.5 text-end tabular-nums text-secondary">{row.research?.averageL10 ?? "—"}</td>
                          <td className="px-4 py-2.5 text-end">
                            <button type="button" onClick={() => onFavorite(row, !favorite)} aria-pressed={favorite} aria-label={favorite ? `Remove ${row.player} ${row.marketLabel} from favorites` : `Add ${row.player} ${row.marketLabel} to favorites`} className={`rounded-md p-1 ${favorite ? "text-accent" : "text-muted hover:text-foreground"}`}><Star size={14} className={favorite ? "fill-current" : ""} /></button>
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="bg-surface-inset text-xs">
                            <td />
                            <td colSpan={14} className="px-3 py-3">
                              <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
                                <div>
                                  <p className="mb-2 text-[10px] font-semibold tracking-wider text-muted">PRICES BY SPORTSBOOK</p>
                                  <div className="flex flex-wrap gap-2">
                                    {[...new Set([...(row.over?.books ?? []), ...(row.under?.books ?? [])].map((price) => price.book))].map((book) => {
                                      const over = row.over?.books.find((price) => price.book === book);
                                      const under = row.under?.books.find((price) => price.book === book);
                                      return (
                                        <div key={book} className="rounded-lg border border-line bg-panel px-3 py-2">
                                          <BookTag book={book} books={books} />
                                          <p className="mt-1 tabular-nums text-[11px] text-secondary">{(over ?? under)?.point ?? ""} · <span className={over?.isBest ? "text-accent" : ""}>O {american(over?.american)}{over?.isBest && " (best)"}</span> / <span className={under?.isBest ? "text-accent" : ""}>U {american(under?.american)}{under?.isBest && " (best)"}</span></p>
                                        </div>
                                      );
                                    })}
                                  </div>
                                  <div className="mt-3 flex gap-2">
                                    {row.over && <button type="button" onClick={() => onOpen(row.over!.selectionId)} className="rounded-lg border border-line px-3 py-1.5 text-[11px] text-muted hover:border-accent-border hover:text-accent">Over line history</button>}
                                    {row.under && <button type="button" onClick={() => onOpen(row.under!.selectionId)} className="rounded-lg border border-line px-3 py-1.5 text-[11px] text-muted hover:border-accent-border hover:text-accent">Under line history</button>}
                                  </div>
                                </div>
                                <div>
                                  <RecentGames values={row.research?.recent ?? []} line={row.line} />
                                  {row.research && <p className="mt-2 text-[10px] text-muted">Season average {row.research.averageSeason ?? "—"} · L10 average {row.research.averageL10 ?? "—"}</p>}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </ScrollTable>
          )}
          {rows.length > limit && <div className="border-t border-line p-3 text-center"><button type="button" onClick={() => setLimit((value) => value + 80)} className="text-[11px] font-semibold text-accent">Show more ({rows.length - limit} remaining)</button></div>}
        </Panel>
      )}
    </div>
  );
}

/** EV and steam badges for a prop row; each opens its evidence. */
function PropBadges({ row }: { row: PropRow }) {
  const evSide = row.over?.tier ? row.over : row.under?.tier ? row.under : null;
  const steamSide = row.over?.signals.steam ? row.over : row.under?.signals.steam ? row.under : row.over ?? row.under;
  const name = (side: PropSide | null) => side === row.over ? "Over" : "Under";
  return (
    <>
      {evSide?.best && <TierBadge tier={evSide.tier} explain={{
        title: `${row.player} ${name(evSide)} ${row.line ?? ""}`.trim(), subtitle: `${row.marketLabel} · ${row.game}`,
        book: evSide.best.book, american: evSide.best.american, decimal: evSide.best.decimal,
        fairProbability: evSide.fair?.probability ?? null, fairSource: evSide.fair?.sourceLabel ?? null, ev: evSide.ev, validation: evSide.validation?.ev,
      }} />}
      {steamSide && <SignalBadges signals={steamSide.signals} explain={{ title: `${row.player} ${name(steamSide)} ${row.line ?? ""}`.trim(), subtitle: `${row.marketLabel} · ${row.game}`, validation: steamSide.validation?.steam }} />}
    </>
  );
}
