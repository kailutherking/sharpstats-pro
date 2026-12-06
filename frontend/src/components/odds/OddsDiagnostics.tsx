import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { api } from "../../lib/api";
import { formatUpdated } from "../../lib/statsFormat";
import { LoadingBlock } from "../stats/StatsUi";
import { Notice } from "./OddsUi";

function Tile({ label, value, tone = "neutral", sub }: { label: string; value: ReactNode; tone?: "good" | "bad" | "neutral"; sub?: ReactNode }) {
  const color = tone === "good" ? "text-positive" : tone === "bad" ? "text-danger" : "text-foreground";
  return (
    <div className="rounded-xl border border-line bg-surface-sunken px-4 py-3">
      <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">{label}</p>
      <p className={`mt-1 text-sm font-bold ${color}`}>{value}</p>
      {sub && <p className="mt-0.5 truncate text-[10px] text-muted">{sub}</p>}
    </div>
  );
}

/** Internal odds-feed health: provider, key presence, refresh times and per-league counts. Reads state only; never buys credits. */
export function OddsDiagnosticsPanel() {
  const query = useQuery({ queryKey: ["odds-diagnostics"], queryFn: api.oddsDiagnostics, refetchInterval: 15_000 });
  const data = query.data;
  if (query.isLoading && !data) {return <LoadingBlock label="Loading feed diagnostics…" />;}
  if (query.error && !data) {return <Notice tone="error">Diagnostics unavailable: {query.error instanceof Error ? query.error.message : "request failed"}. The API itself may be down.</Notice>;}
  if (!data) {return null;}
  const { provider, cache, totals, scheduler } = data;
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <p className="text-sm font-semibold">Odds feed diagnostics</p>
          <p className="mt-1 text-[11px] text-muted">Internal view of the odds pipeline. Checked {formatUpdated(data.generatedAt)}.</p>
        </div>
        <button type="button" onClick={() => void query.refetch()} className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-[11px] text-muted hover:text-foreground">
          <RefreshCw size={12} className={query.isFetching ? "animate-spin text-accent" : ""} />Recheck
        </button>
      </div>
      {provider.warning && <div className="border-b border-line px-5 py-3"><Notice tone="warn">{provider.warning}</Notice></div>}
      <div className="grid gap-2 p-5 sm:grid-cols-3 lg:grid-cols-7">
        <Tile label="Provider" value={provider.connected ? "Connected" : "Disconnected"} tone={provider.connected ? "good" : "bad"} sub={`${provider.label} · ODDS_PROVIDER=${provider.setting}`} />
        <Tile label="API key" value={provider.apiKeyPresent ? "Present" : "Missing"} tone={provider.apiKeyPresent ? "good" : "bad"} sub="ODDS_API_KEY" />
        <Tile label="Last refresh" value={totals.lastRefreshAt ? formatUpdated(totals.lastRefreshAt) : "Never"} tone={totals.lastRefreshAt ? "neutral" : "bad"} sub={totals.lastRefreshAt ? new Date(totals.lastRefreshAt).toLocaleString() : "No refresh has succeeded"} />
        <Tile label="Games pulled" value={totals.games.toLocaleString()} />
        <Tile label="Markets pulled" value={totals.markets.toLocaleString()} sub={`${totals.selections.toLocaleString()} priced sides`} />
        <Tile label="Sportsbooks" value={totals.sportsbooks.toLocaleString()} sub={typeof provider.credits?.remaining === "number" ? `${provider.credits.remaining.toLocaleString()} credits left` : undefined} />
        <Tile label="Cache" value={cache.status === "healthy" ? "Healthy" : "Error"} tone={cache.status === "healthy" ? "good" : "bad"} sub={cache.error ?? (cache.recentErrors ? `${cache.recentErrors} refresh errors in the last hour` : "Refresh log writable")} />
      </div>
      <div className="overflow-x-auto border-t border-line">
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead><tr className="text-[9px] font-semibold uppercase tracking-wider text-muted">
            <th className="px-5 py-3">League</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Source</th><th className="px-3 py-3">Last refresh</th>
            <th className="px-3 py-3">Games</th><th className="px-3 py-3">With lines</th><th className="px-3 py-3">Markets</th><th className="px-3 py-3">Books</th><th className="px-5 py-3">Last error</th>
          </tr></thead>
          <tbody>{data.sports.map((row) => (
            <tr key={row.sport} className="border-t border-line/80">
              <td className="px-5 py-3 font-semibold text-foreground">{row.label}</td>
              <td className="px-3 py-3"><span className={row.connected ? "text-positive" : row.lastAttemptAt ? "text-danger" : "text-muted"}>{row.connected ? "Connected" : row.lastAttemptAt ? "Disconnected" : "Not requested yet"}</span></td>
              <td className="px-3 py-3 text-secondary">{row.source === "the-odds-api" ? "The Odds API" : row.source === "espn" ? "ESPN (DraftKings)" : "—"}{row.fallback ? <span className="ml-1 text-warning">(fallback)</span> : null}</td>
              <td className="px-3 py-3 text-secondary" title={row.nextRefreshAt ? `Next refresh ${new Date(row.nextRefreshAt).toLocaleTimeString()}` : undefined}>{row.lastRefreshAt ? formatUpdated(row.lastRefreshAt) : "Never"}</td>
              <td className="px-3 py-3 text-secondary">{row.games}</td>
              <td className="px-3 py-3 text-secondary">{row.gamesWithLines}</td>
              <td className="px-3 py-3 text-secondary">{row.markets}</td>
              <td className="px-3 py-3 text-secondary">{row.sportsbooks}</td>
              <td className="max-w-[260px] truncate px-5 py-3 text-danger" title={row.lastError ?? row.fallback ?? undefined}>{row.lastError ?? (row.fallback ? <span className="text-warning">{row.fallback}</span> : <span className="text-muted">—</span>)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className="border-t border-line px-5 py-3 text-[10px] text-muted">
        Scheduler {scheduler.enabled ? "on" : "off (ODDS_AUTO_REFRESH=false)"} · open leagues refresh every {scheduler.refreshSeconds}s{scheduler.creditPacing ? " (credit-paced)" : ""} · others every {scheduler.backgroundMinutes || "—"} min · a league counts as open for {scheduler.idleSeconds}s after its last view.
      </p>
    </div>
  );
}
