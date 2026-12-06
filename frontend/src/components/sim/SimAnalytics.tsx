import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { SimGroup } from "../../lib/simTypes";
import { CurveChart } from "../Charts";
import { ScrollTable } from "../ScrollTable";
import { QueryError } from "../QueryError";

const usd = (value: number) => `${value < 0 ? "-" : ""}$${Math.abs(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const signedPct = (value: number | null) => value === null ? "—" : `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`;
const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });

function GroupTable({ title, note, rows, empty }: { title: string; note?: string; rows: Array<SimGroup>; empty: string }) {
  return <div className="overflow-hidden rounded-2xl border border-line bg-panel">
    <div className="border-b border-line px-5 py-4"><p className="text-sm font-semibold">{title}</p>{note && <p className="mt-1 text-xs text-muted">{note}</p>}</div>
    {!rows.length ? <p className="px-5 py-6 text-xs text-muted">{empty}</p> : <ScrollTable label={title}><table className="w-full min-w-[440px] text-left text-xs tabular-nums">
      <thead><tr className="text-xs font-semibold tracking-wide text-muted"><th className="px-5 py-2.5">GROUP</th><th className="px-3 py-2.5 text-right">BETS</th><th className="px-3 py-2.5 text-right">W-L</th><th className="px-3 py-2.5 text-right">ROI</th><th className="px-3 py-2.5 text-right">UNITS</th><th className="px-5 py-2.5 text-right">P/L</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.label} className="border-t border-line">
        <td className="px-5 py-2.5 font-medium capitalize">{row.label}</td><td className="px-3 py-2.5 text-right text-muted">{row.bets}</td><td className="px-3 py-2.5 text-right text-muted">{row.wins}-{row.losses}</td>
        <td className={`px-3 py-2.5 text-right ${row.roi >= 0 ? "text-accent" : "text-danger"}`}>{signedPct(row.roi)}</td><td className="px-3 py-2.5 text-right">{row.units >= 0 ? "+" : ""}{row.units.toFixed(2)}u</td>
        <td className={`px-5 py-2.5 text-right font-semibold ${row.profitLoss >= 0 ? "text-foreground" : "text-danger"}`}>{row.profitLoss > 0 ? "+" : ""}{usd(row.profitLoss)}</td>
      </tr>)}</tbody></table></ScrollTable>}
  </div>;
}

/** Performance of simulated wagers: curves, ROI by sport, conference, bet type and sportsbook, and NCAA splits. */
export function SimAnalytics() {
  const analytics = useQuery({ queryKey: ["sim-analytics"], queryFn: api.simAnalytics });
  const history = useQuery({ queryKey: ["bankroll-history"], queryFn: api.bankrollHistory });
  const data = analytics.data;
  if (!data) {
    return <div className="mt-6">{analytics.isPending ? <p role="status" className="text-sm text-muted">Loading betting analytics…</p> : <QueryError message="Couldn’t load betting analytics." onRetry={() => void analytics.refetch()} />}</div>;
  }
  const totals = data.totals;
  const tiles: Array<[string, string]> = [
    ["Betting P/L", `${totals.profitLoss > 0 ? "+" : ""}${usd(totals.profitLoss)}`], ["ROI", signedPct(totals.roi)], ["Units", `${totals.units >= 0 ? "+" : ""}${totals.units.toFixed(2)}u`],
    ["Win rate", `${totals.winRate.toFixed(1)}% (${totals.wins}-${totals.losses})`], ["Avg CLV", signedPct(totals.avgClv)], ["Avg EV at bet", signedPct(totals.avgEv)],
  ];
  return <div className="mt-8">
    <div className="mb-4"><p className="mb-2 text-xs font-bold tracking-wide text-accent uppercase">Bet performance</p><h3 className="font-display text-xl font-extrabold">Betting performance</h3><p className="mt-1 text-sm text-muted">Bet-slip wagers only. {totals.bets} settled · {data.bankroll.pendingBets} open with {usd(data.bankroll.exposure)} at risk.</p></div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">{tiles.map(([label, value]) => <div key={label} className="rounded-2xl border border-line bg-panel p-4"><p className="text-xs text-muted">{label}</p><p className="mt-2 font-display text-lg font-bold tabular-nums">{value}</p></div>)}</div>
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <div className="rounded-2xl border border-line bg-panel p-5"><p className="text-sm font-semibold">Profit curve</p><p className="mb-3 mt-1 text-xs text-muted">Cumulative profit of settled bets</p>
        <CurveChart id="simProfit" name="Cumulative P/L" signed empty="Your profit curve starts with your first graded bet." points={data.profitCurve.map((point) => ({ label: day(point.date), value: point.cumulative }))} /></div>
      <div className="rounded-2xl border border-line bg-panel p-5"><p className="text-sm font-semibold">Bankroll curve</p><p className="mb-3 mt-1 text-xs text-muted">Bankroll at the end of each day: graded bets plus research credits</p>
        {history.data ? <CurveChart id="simBankroll" name="Bankroll" empty="Your bankroll curve starts with your first research credit or settled bet." points={history.data.curve.map((point) => ({ label: day(point.date), value: point.bankroll }))} />
          : history.isPending ? <p role="status" className="text-sm text-muted">Loading bankroll history…</p> : <QueryError message="Couldn’t load bankroll history." onRetry={() => void history.refetch()} />}</div>
    </div>
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <GroupTable title="Sport ROI" rows={data.bySport} empty="No graded bets yet." />
      <GroupTable title="Bet type ROI" rows={data.byBetType} empty="No graded bets yet." />
      <GroupTable title="Sportsbook ROI" rows={data.byBook} empty="No graded bets yet." />
      <GroupTable title="Conference ROI" note="NCAA wagers by conference; games between two leagues count as non-conference." rows={data.byConference} empty="No settled NCAA wagers yet." />
      <GroupTable title="NCAA by market" note="Singles on college basketball, split by market and period." rows={data.ncaa.markets} empty="No settled NCAA singles yet." />
      <GroupTable title="NCAA sides and totals" note="Home teams vs road teams, overs vs unders." rows={data.ncaa.sides} empty="No settled NCAA sides or totals yet." />
    </div>
  </div>;
}

/** Bankroll page: what is reserved by open simulated wagers, and the ledger of every movement. */
export function BankrollLedger() {
  const history = useQuery({ queryKey: ["bankroll-history"], queryFn: api.bankrollHistory });
  const data = history.data;
  if (!data) {
    return <div className="mt-4">{history.isPending ? <p role="status" className="text-sm text-muted">Loading bankroll history…</p> : <QueryError message="Couldn’t load bankroll history." onRetry={() => void history.refetch()} />}</div>;
  }
  const bankroll = data.bankroll;
  return <div className="mt-4">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {[["Available to stake", usd(bankroll.available)], ["Open exposure", usd(bankroll.exposure)], ["Risk", `${bankroll.riskPct.toFixed(1)}% of bankroll`], ["Units at risk", `${bankroll.exposureUnits.toFixed(2)}u`], ["Open bets", `${bankroll.pendingBets} · potential payout ${usd(bankroll.potentialPayout)}`]]
        .map(([label, value]) => <div key={label} className="rounded-2xl border border-line bg-panel p-4"><p className="text-xs text-muted">{label}</p><p className="mt-2 font-display text-lg font-bold tabular-nums">{value}</p></div>)}
    </div>
    <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr]">
      <div className="rounded-2xl border border-line bg-panel p-5"><p className="text-sm font-semibold">Bankroll growth</p><p className="mb-3 mt-1 text-xs text-muted">Settled bankroll by day</p>
        <CurveChart id="bankrollGrowth" name="Bankroll" empty="Your bankroll curve starts with your first research credit or graded bet." points={data.curve.map((point) => ({ label: day(point.date), value: point.bankroll }))} /></div>
      <div className="overflow-hidden rounded-2xl border border-line bg-panel"><div className="border-b border-line px-5 py-4"><p className="text-sm font-semibold">Bankroll transactions</p><p className="mt-1 text-xs text-muted">Research credits, stakes, payouts and refunds</p></div>
        {!data.transactions.length ? <p className="px-5 py-6 text-xs text-muted">No activity yet. Research credits and bet stakes appear here.</p>
          : <ul className="max-h-[300px] divide-y divide-line overflow-y-auto">{data.transactions.map((row) => <li key={row.id} className="flex items-center justify-between gap-3 px-5 py-3 text-xs">
            <div className="min-w-0"><p className="font-medium">{row.note || row.kind}</p><p className="mt-0.5 text-xs capitalize text-muted">{row.kind} · {new Date(row.createdAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p></div>
            <div className="text-right tabular-nums"><p className={`font-semibold ${row.amount >= 0 ? "text-accent" : "text-foreground"}`}>{row.amount > 0 ? "+" : ""}{usd(row.amount)}</p><p className="mt-0.5 text-xs text-muted">{usd(row.balanceAfter)} available</p></div>
          </li>)}</ul>}
      </div>
    </div>
  </div>;
}
