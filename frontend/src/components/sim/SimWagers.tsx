import { useRefreshInterval } from "../../lib/autoRefresh";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ConfirmAction } from "../ConfirmAction";
import { QueryError } from "../QueryError";
import { LoadingBlock } from "../stats/StatsUi";
import { RefreshCw } from "lucide-react";
import { api } from "../../lib/api";
import { american } from "../../lib/oddsFormat";
import type { Wager } from "../../lib/simTypes";
import { SIM_QUERY_KEYS } from "./BetSlip";

const usd = (value: number) => `${value < 0 ? "-" : ""}$${Math.abs(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const when = (iso: string | null) => iso ? new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—";
const STATUS_STYLE: Record<Wager["status"], string> = {
  open: "bg-warning-subtle text-warning", won: "bg-accent-subtle text-accent", lost: "bg-danger-subtle text-danger", push: "bg-surface-muted text-secondary", void: "bg-surface-muted text-secondary",
};

/** Open positions and settled history for simulated wagers, with exposure against the bankroll. */
export function SimWagers() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"open" | "settled">("open");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [confirmation, setConfirmation] = useState<{ wager: Wager; kind: "cancel" | "refund" } | null>(null);
  const openQuery = useQuery({ queryKey: ["open-bets"], queryFn: api.openBets, refetchInterval: useRefreshInterval(60_000) });
  const settledQuery = useQuery({ queryKey: ["sim-bets", "settled"], queryFn: () => api.simBets("settled"), enabled: tab === "settled" });
  const bankroll = openQuery.data?.bankroll;
  const visibleQuery = tab === "open" ? openQuery : settledQuery;
  const wagers = visibleQuery.data?.wagers ?? [];
  const listName = tab === "open" ? "pending bets" : "settled bets";
  const refresh = () => { for (const key of SIM_QUERY_KEYS) { void queryClient.invalidateQueries({ queryKey: [key] }); } };

  async function run(id: string, failure: string, work: () => Promise<string>) {
    if (busy) { return; }
    setError("");
    setMessage("");
    setBusy(id);
    try { setMessage(await work()); refresh(); return true; }
    catch (error_) { setError(error_ instanceof Error ? error_.message : failure); return false; }
    finally { setBusy(""); }
  }
  const grade = () => run("grade", "Couldn’t check bet results. Try again.", async () => {
    const result = await api.gradeOpenBets();
    if (result.settled) { return `Results updated. ${result.won} won, ${result.lost} lost, ${result.refunded} refunded.`; }
    return result.checked ? "No final results yet. Bets settle automatically after the games finish." : "No pending bets have started yet.";
  });
  async function confirmRefund() {
    if (!confirmation) { return; }
    const { wager, kind } = confirmation;
    const refunded = await run(wager.id, "Couldn’t refund the stake. Try again.", async () => {
      if (kind === "cancel") {
        await api.voidWager(wager.id);
        return "Bet cancelled. Your stake is back in your Research Bankroll.";
      }
      await api.settleWager(wager.id, "push");
      return "Stake refunded to your Research Bankroll.";
    });
    if (refunded) { setConfirmation(null); }
  }

  return <div className="mb-4 overflow-hidden rounded-2xl border border-line bg-panel">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
      <div><p className="text-sm font-semibold">Your bets <span className="ml-1 rounded-sm bg-warning-subtle px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-warning">RESEARCH BANKROLL</span></p><p className="mt-1 text-[11px] text-muted">Placed from the bet slip, staked from your Research Bankroll and graded automatically from final scores.</p></div>
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
        <div className="flex min-w-0 max-w-full flex-wrap rounded-lg border border-line p-0.5 text-xs">{(["open", "settled"] as const).map((value) => <button key={value} type="button" onClick={() => setTab(value)} aria-pressed={tab === value} className={`rounded-md px-3 py-1.5 wrap-anywhere ${tab === value ? "bg-accent-selected font-semibold text-accent underline underline-offset-2" : "text-muted hover:text-foreground"}`}>{value === "open" ? openQuery.data ? `Pending (${openQuery.data.wagers.length})` : "Pending" : "Settled"}</button>)}</div>
        <button type="button" onClick={() => void grade()} aria-busy={busy === "grade"} disabled={Boolean(busy)} className="flex min-w-0 items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-start text-xs wrap-anywhere hover:border-accent-border hover:text-accent disabled:opacity-50"><RefreshCw size={12} className={busy === "grade" ? "animate-spin" : ""} />{busy === "grade" ? "Checking results…" : "Check bet results"}</button>
      </div>
    </div>
    {bankroll && <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-xs sm:grid-cols-5">
      {[["Available", usd(bankroll.available)], ["Exposure", usd(bankroll.exposure)], ["Risk", `${bankroll.riskPct.toFixed(1)}% · ${bankroll.exposureUnits.toFixed(1)}u`], ["Pending bets", String(bankroll.pendingBets)], ["Potential payout", usd(bankroll.potentialPayout)]]
        .map(([label, value]) => <div key={label} className="bg-panel px-5 py-3"><p className="text-[10px] text-muted">{label}</p><p className="mt-1 font-semibold tabular-nums">{value}</p></div>)}
    </div>}
    <div role="status">{message && <p className="border-b border-line px-5 py-2.5 text-xs text-muted">{message}</p>}</div>
    {error && !confirmation && <p role="alert" className="border-b border-line px-5 py-2.5 text-xs text-danger">{error}</p>}
    {visibleQuery.isLoading ? <LoadingBlock label={`Loading ${listName}…`} /> : visibleQuery.isError && !visibleQuery.data ? (
      <div className="p-4"><QueryError message={`Couldn’t load ${listName}.`} onRetry={() => void visibleQuery.refetch()} /></div>
    ) : !wagers.length ? <p className="px-5 py-8 text-center text-xs text-muted">{tab === "open" ? "No pending bets. Select odds above to add a pick to your bet slip." : "No settled bets yet. Bets settle automatically after the games finish."}</p>
      : <ul className="divide-y divide-line">{wagers.map((wager) => <li key={wager.id} className="px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 basis-40">
            <p className="text-xs font-semibold leading-normal wrap-anywhere">{wager.legs.length === 1 ? wager.legs[0].label : `${wager.legs.length}-leg ${wager.betTypeLabel.toLowerCase()}`} <span className={`ms-1 rounded-md px-2 py-0.5 text-[9px] font-semibold capitalize ${STATUS_STYLE[wager.status]}`}>{wager.status}</span></p>
            <p className="mt-1 text-[10px] text-muted">{wager.sport.toUpperCase()}{wager.conference ? ` · ${wager.conference}` : ""} · {wager.betTypeLabel} · {wager.sportsbook} · placed {when(wager.placedAt)}{wager.startsAt && wager.status === "open" ? ` · starts ${when(wager.startsAt)}` : ""}</p>
            <ul className="mt-2 space-y-1">{wager.legs.map((leg) => <li key={leg.id} className="flex flex-wrap items-center gap-x-2 text-[11px] text-secondary">
              {wager.legs.length > 1 && <span className={`capitalize ${leg.status === "won" ? "text-accent" : leg.status === "lost" ? "text-danger" : leg.status === "open" ? "text-warning" : "text-muted"}`}>{leg.status}</span>}
              <span className="min-w-0 wrap-anywhere">{wager.legs.length > 1 ? `${leg.label} (${american(leg.oddsAmerican)})` : leg.event}</span>
              {leg.resultNote && <span className="min-w-0 wrap-anywhere text-muted">· {leg.resultNote}</span>}
              {leg.closingAmerican !== null && <span className="text-muted">· closed {american(leg.closingAmerican)}</span>}
            </li>)}</ul>
          </div>
          <div className="text-end text-xs tabular-nums">
            <p className="font-display text-sm font-bold">{american(wager.oddsAmerican)}</p>
            <p className="mt-1 text-muted">{usd(wager.stake)} · {wager.units.toFixed(2)}u</p>
            {wager.status === "open" ? <p className="mt-1 text-muted">Potential payout <span className="font-semibold text-foreground">{usd(wager.potentialPayout)}</span></p>
              : <p className={`mt-1 font-semibold ${wager.profitLoss > 0 ? "text-accent" : wager.profitLoss < 0 ? "text-danger" : "text-muted"}`}>{wager.profitLoss > 0 ? "+" : ""}{usd(wager.profitLoss)}</p>}
            {(wager.evPct !== null || wager.clvPct !== null) && <p className="mt-1 text-[10px] text-muted">{wager.evPct !== null ? `EV ${wager.evPct >= 0 ? "+" : ""}${wager.evPct.toFixed(1)}%` : ""}{wager.evPct !== null && wager.clvPct !== null ? " · " : ""}{wager.clvPct !== null ? `CLV ${wager.clvPct >= 0 ? "+" : ""}${wager.clvPct.toFixed(1)}%` : ""}</p>}
          </div>
        </div>
        {(wager.canVoid || wager.canSettle) && <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {wager.canVoid && <button type="button" disabled={Boolean(busy)} onClick={() => { setError(""); setConfirmation({ wager, kind: "cancel" }); }} className="rounded-md border border-line px-2.5 py-1.5 hover:border-danger-border hover:text-danger disabled:opacity-50">Cancel bet and refund stake</button>}
          {wager.canSettle && <><span className="text-muted">{wager.betType === "future" ? "Futures don’t settle automatically yet." : "No result could be matched to this bet."}</span>
            <button type="button" disabled={Boolean(busy)} onClick={() => { setError(""); setConfirmation({ wager, kind: "refund" }); }} className="rounded-md border border-line px-2.5 py-1 hover:border-accent-border hover:text-accent disabled:opacity-50">Refund stake</button></>}
        </div>}
      </li>)}</ul>}
    {confirmation && <ConfirmAction title={confirmation.kind === "cancel" ? "Cancel this bet?" : "Refund this bet?"} confirmLabel={confirmation.kind === "cancel" ? "Cancel bet" : "Refund stake"} cancelLabel="Keep bet" onConfirm={confirmRefund} onClose={() => setConfirmation(null)}>
      <p>{usd(confirmation.wager.stake)} will return to your Research Bankroll and the bet will close. You can’t undo this.</p>
      {error && <p role="alert" className="mt-2 text-danger">{error}</p>}
    </ConfirmAction>}
  </div>;
}
