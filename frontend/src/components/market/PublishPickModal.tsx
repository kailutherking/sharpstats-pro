import { useState } from "react";
import type { FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { PickAccess, PreviewField } from "../../lib/marketTypes";
import { american, priceLine, startTime } from "../../lib/oddsFormat";
import type { OddsSport, Selection } from "../../lib/oddsTypes";
import { useAction } from "../../lib/useAction";
import { Modal, ModalCloseButton } from "../Modal";
import { bookName } from "../odds/OddsUi";
import { QueryError } from "../QueryError";
import { inputClass, Segmented } from "../stats/StatsUi";
import { ActionStatus, labelClass, primaryButton, sheetClass } from "./marketUi";

export const SPORT_OPTIONS: Array<{ value: OddsSport; label: string }> = [
  { value: "nba", label: "NBA" }, { value: "nfl", label: "NFL" }, { value: "mlb", label: "MLB" }, { value: "nhl", label: "NHL" }, { value: "ncaab", label: "NCAAB" },
];
const PREVIEWS: Array<{ value: PreviewField; label: string }> = [
  { value: "market", label: "Market" }, { value: "eventStart", label: "Start time" }, { value: "event", label: "Teams" }, { value: "odds", label: "Odds" }, { value: "sportsbook", label: "Sportsbook" }, { value: "units", label: "Units" },
];
const field = `${inputClass} mt-1.5 w-full`;
const nameOf = (selection: Selection) => (selection.participant ? `${selection.participant} ${selection.selection}` : selection.selection);

/** Publishes a pick at a price on the odds board (checked again by the server), or a hand-entered, unverified one. */
export function PublishPickModal({ access: initialAccess, canSell, onClose, onPublished }: { access: PickAccess; canSell: boolean; onClose: () => void; onPublished: () => void }) {
  const queryClient = useQueryClient();
  const [source, setSource] = useState<"board" | "manual">("board");
  const [access, setAccess] = useState<PickAccess>(initialAccess);
  const [sport, setSport] = useState<OddsSport>("nba");
  const [gameId, setGameId] = useState("");
  const [market, setMarket] = useState("");
  const [selectionId, setSelectionId] = useState("");
  const [book, setBook] = useState("");
  const [units, setUnits] = useState("1");
  const [analysis, setAnalysis] = useState("");
  const [previewFields, setPreviewFields] = useState<Array<PreviewField>>(["market", "eventStart"]);
  const [reveal, setReveal] = useState(false);
  const [manual, setManual] = useState({ sport: "other", league: "", event: "", player: "", market: "", selection: "", line: "", sportsbook: "", american: "", eventStart: "" });
  const action = useAction();
  const [openedAt] = useState(Date.now);
  const board = useQuery({ queryKey: ["publish-board", sport], queryFn: () => api.oddsBoard({ sport, context: "slip" }), enabled: source === "board", staleTime: 30_000 });
  const detail = useQuery({ queryKey: ["publish-board", sport, gameId], queryFn: () => api.oddsBoard({ sport, gameId, context: "slip" }), enabled: source === "board" && Boolean(gameId), staleTime: 30_000 });
  const games = (board.data?.games ?? []).filter((game) => game.status === "pregame" && Date.parse(game.commenceTime) > openedAt);
  const selections = (detail.data?.selections ?? []).filter((selection) => selection.books.some((price) => price.priced));
  const markets = [...new Map(selections.map((selection) => [selection.market, selection.marketLabel]))];
  const options = selections.filter((selection) => selection.market === market);
  const selection = options.find((item) => item.id === selectionId);
  const prices = selection?.books.filter((price) => price.priced) ?? [];
  const price = prices.find((item) => item.book === book);
  const size = Number(units);
  const ready = size >= 0.1 && size <= 10 && (source === "board" ? Boolean(selection && price) : Boolean(manual.event && manual.market && manual.selection && manual.sportsbook && manual.american && manual.eventStart));

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready) { return; }
    void action.run(async () => {
      try {
        if (source === "board" && selection && price) {
          await api.publishPick({ source, access, sport, gameId, selectionId: selection.id, book: price.book, american: price.american, units: size, analysis: analysis.trim(), previewFields, revealAfterSettlement: reveal });
        } else {
          const league = SPORT_OPTIONS.find((item) => item.value === manual.sport);
          await api.publishPick({
            source: "manual", sport: league?.value ?? "other", league: manual.league.trim(), event: manual.event.trim(), player: manual.player.trim(), market: manual.market.trim(), selection: manual.selection.trim(),
            line: manual.line.trim() ? Number(manual.line) : null, sportsbook: manual.sportsbook.trim(), american: Number(manual.american), units: size, analysis: analysis.trim(), eventStart: new Date(manual.eventStart).toISOString(),
          });
        }
      } catch (error) {
        // The usual reason is a moved price, so load the current one before the next try.
        await detail.refetch();
        throw error;
      }
      for (const queryKey of ["published-picks", "studio", "feed", "social-picks", "profile"]) { void queryClient.invalidateQueries({ queryKey: [queryKey] }); }
      onPublished();
      onClose();
    });
  }
  const setField = (key: keyof typeof manual) => (event: { target: { value: string } }) => setManual({ ...manual, [key]: event.target.value });
  return <Modal aria-label="Publish a pick" onClose={() => { if (!action.busy) { onClose(); } }} className={sheetClass}>
    <form onSubmit={submit}>
      <div className="flex items-start justify-between gap-3"><h3 className="font-display text-lg font-bold">Publish a pick</h3><ModalCloseButton onClose={onClose} disabled={action.busy} /></div>
      <div className="mt-4"><Segmented label="Where the odds come from" value={source} onChange={setSource} options={[{ value: "board", label: "From the odds board" }, { value: "manual", label: "Enter by hand" }]} /></div>
      {source === "board" ? <>
        {canSell && <fieldset className="mt-4"><legend className="text-xs text-muted">Who can see it</legend><div className="mt-1.5"><Segmented label="Access" value={access} onChange={setAccess} options={[{ value: "free", label: "Free: everyone" }, { value: "premium", label: "Premium: subscribers" }]} /></div></fieldset>}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className={labelClass}>Sport<select value={sport} onChange={(event) => { const next = SPORT_OPTIONS.find((item) => item.value === event.target.value); if (next) { setSport(next.value); setGameId(""); setMarket(""); setSelectionId(""); setBook(""); } }} className={field}>{SPORT_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
          <label className={labelClass}>Game<select value={gameId} onChange={(event) => { setGameId(event.target.value); setMarket(""); setSelectionId(""); setBook(""); }} disabled={!games.length} className={field}><option value="">{board.isPending ? "Loading games…" : games.length ? "Choose a game" : "No upcoming games"}</option>{games.map((game) => <option key={game.id} value={game.id}>{game.awayTeam} at {game.homeTeam} · {startTime(game.commenceTime)}</option>)}</select></label>
          <label className={labelClass}>Market<select value={market} onChange={(event) => { setMarket(event.target.value); setSelectionId(""); setBook(""); }} disabled={!markets.length} className={field}><option value="">{gameId && detail.isPending ? "Loading markets…" : gameId && !markets.length ? "No prices for this game" : "Choose a market"}</option>{markets.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
          <label className={labelClass}>Selection<select value={selectionId} onChange={(event) => { setSelectionId(event.target.value); setBook(options.find((item) => item.id === event.target.value)?.best?.book ?? ""); }} disabled={!options.length} className={field}><option value="">Choose a side</option>{options.map((item) => <option key={item.id} value={item.id}>{nameOf(item)}{item.point === null ? "" : ` ${item.point}`}</option>)}</select></label>
          <label className={labelClass}>Sportsbook price<select value={price ? book : ""} onChange={(event) => setBook(event.target.value)} disabled={!prices.length} className={field}><option value="">Choose a price</option>{selection && prices.map((item) => <option key={item.book} value={item.book}>{bookName(detail.data?.books, item.book)}: {priceLine(selection, item)} {american(item.american)}</option>)}</select></label>
          <label className={labelClass}>Units (0.1 to 10)<input value={units} onChange={(event) => setUnits(event.target.value)} type="number" min={0.1} max={10} step={0.1} className={field} /></label>
        </div>
        {(board.isError || detail.isError) && <div className="mt-3"><QueryError message="Current market data could not be verified, so nothing can be published from the board right now." onRetry={() => { void board.refetch(); if (gameId) { void detail.refetch(); } }} /></div>}
        {access === "premium" && <fieldset className="mt-4 rounded-xl border border-line p-3"><legend className="px-1 text-xs font-semibold">Free preview</legend>
          <p className="text-[11px] text-muted">People who haven&apos;t subscribed see your name, the league and what you tick here. They never see the selection, line or analysis.</p>
          <div className="mt-2 grid grid-cols-2 gap-1.5">{PREVIEWS.map((item) => <label key={item.value} className="flex min-h-7 items-center gap-2 text-xs"><input type="checkbox" checked={previewFields.includes(item.value)} onChange={(event) => setPreviewFields(event.target.checked ? [...previewFields, item.value] : previewFields.filter((value) => value !== item.value))} className="h-4 w-4 accent-checked" />{item.label}</label>)}</div>
          <label className="mt-2 flex min-h-7 items-center gap-2 border-t border-line pt-2 text-xs"><input type="checkbox" checked={reveal} onChange={(event) => setReveal(event.target.checked)} className="h-4 w-4 accent-checked" />Show the full pick to everyone once it settles</label>
        </fieldset>}
      </> : <>
        <p className="mt-4 rounded-xl border border-warning-border bg-warning-subtle px-4 py-3 text-xs text-warning">Current market data could not be verified for picks entered by hand. They&apos;re always free, labelled self-reported, and left out of your verified record.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className={labelClass}>Sport<select value={manual.sport} onChange={setField("sport")} className={field}>{SPORT_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}<option value="other">Other</option></select></label>
          <label className={labelClass}>League (optional)<input value={manual.league} onChange={setField("league")} maxLength={80} className={field} /></label>
          <label className={`${labelClass} sm:col-span-2`}>Event<input value={manual.event} onChange={setField("event")} required minLength={3} maxLength={180} placeholder="Away team at home team" className={field} /></label>
          <label className={labelClass}>Player (optional)<input value={manual.player} onChange={setField("player")} maxLength={120} className={field} /></label>
          <label className={labelClass}>Market<input value={manual.market} onChange={setField("market")} required minLength={2} maxLength={80} placeholder="Moneyline" className={field} /></label>
          <label className={labelClass}>Selection<input value={manual.selection} onChange={setField("selection")} required maxLength={180} className={field} /></label>
          <label className={labelClass}>Line (optional)<input value={manual.line} onChange={setField("line")} type="number" step={0.5} className={field} /></label>
          <label className={labelClass}>Sportsbook<input value={manual.sportsbook} onChange={setField("sportsbook")} required minLength={2} maxLength={80} className={field} /></label>
          <label className={labelClass}>American odds<input value={manual.american} onChange={setField("american")} required type="number" step={1} placeholder="-110" className={field} /></label>
          <label className={labelClass}>Start time<input value={manual.eventStart} onChange={setField("eventStart")} required type="datetime-local" className={field} /></label>
          <label className={labelClass}>Units (0.1 to 10)<input value={units} onChange={(event) => setUnits(event.target.value)} type="number" min={0.1} max={10} step={0.1} className={field} /></label>
        </div>
      </>}
      <label className={`${labelClass} mt-3`}>Analysis (optional)<textarea value={analysis} onChange={(event) => setAnalysis(event.target.value)} rows={3} maxLength={500} className={`${field} resize-none`} /></label>
      <p className="mt-3 text-[11px] leading-relaxed text-muted">Once published, the selection, line, odds and units are fixed. {source === "board" && "The pick settles from the final score and counts in your record even if you hide it later. "}Don&apos;t promise wins.</p>
      <ActionStatus action={action} />
      <button type="submit" aria-busy={action.busy} aria-disabled={action.busy || !ready} className={`${primaryButton} mt-4 w-full`}>{action.busy ? "Publishing…" : source === "board" && access === "premium" ? "Publish premium pick" : "Publish free pick"}</button>
    </form>
  </Modal>;
}
