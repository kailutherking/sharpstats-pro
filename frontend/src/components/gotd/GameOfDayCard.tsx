import type { GameOfDay, LeagueGamesOfDay } from "../../lib/gotdTypes";
import { ModelConfidenceCard } from "./ModelConfidenceCard";
import { SportsbookComparisonCard } from "./SportsbookComparisonCard";
import { AddToSlip, americanText, pctText, Stat, startText } from "./gotdUi";

function TeamColumn({ side, label }: { side: GameOfDay["home"]; label: string }) {
  return <div className="min-w-0 rounded-xl border border-line bg-[#0e1416] p-3">
    <div className="flex items-center gap-2">{side.logo && <img src={side.logo} alt="" className="h-7 w-7 object-contain" />}<div className="min-w-0"><p className="truncate text-sm font-bold text-white">{side.rank ? <span className="mr-1 text-lime">#{side.rank}</span> : null}{side.name}</p><p className="text-[10px] text-muted">{label} · {side.record}</p></div></div>
    <dl className="mt-3 space-y-1 text-[11px]">
      <div className="flex justify-between"><dt className="text-muted">Last 10</dt><dd className="text-white">{side.last10 || "—"}</dd></div>
      <div className="flex justify-between"><dt className="text-muted">{label === "Home" ? "Home record" : "Road record"}</dt><dd className="text-white">{side.venueRecord || "—"}</dd></div>
      <div className="flex justify-between"><dt className="text-muted">Margin/game (adj.)</dt><dd className="text-white">{side.ratingPerGame > 0 ? "+" : ""}{side.ratingPerGame.toFixed(1)}</dd></div>
      {side.metrics.map((metric) => <div key={metric.label} className="flex justify-between"><dt className="text-muted">{metric.label}</dt><dd className="text-white">{metric.value}</dd></div>)}
      <div className="flex justify-between"><dt className="text-muted">Injuries</dt><dd className={side.injuryAdjustment < 0 ? "text-amber-300" : "text-white"}>{side.injuryAdjustment < 0 ? side.injuryAdjustment.toFixed(1) : "None key"}</dd></div>
      {side.backToBack && <div className="flex justify-between"><dt className="text-muted">Rest</dt><dd className="text-amber-300">Back-to-back</dd></div>}
    </dl>
    {side.injuredPlayers.length > 0 && <p className="mt-2 text-[10px] text-muted">Out/doubtful: {side.injuredPlayers.slice(0, 3).join(", ")}</p>}
  </div>;
}

/** League card: the Game of the Day with lines, model numbers, recommended bet, reasons and book comparison. */
export function GameOfDayCard({ data, retired }: { data: LeagueGamesOfDay; retired: Array<string> }) {
  const g = data.gameOfDay!;
  const rec = g.recommended;
  return <div className="rounded-2xl border border-line bg-panel p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="text-[10px] font-bold tracking-[0.17em] text-lime">{data.label.toUpperCase()} GAME OF THE DAY</p><h3 className="mt-1 font-display text-lg font-extrabold text-white">{g.away.name} @ {g.home.name}</h3><p className="mt-0.5 text-[11px] text-muted">{startText(g.game.start)} · {data.gamesEvaluated} game{data.gamesEvaluated === 1 ? "" : "s"} analyzed on this slate</p></div>
      {rec && <AddToSlip pick={rec} />}
    </div>
    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
      <Stat label="Current line" value={g.currentLine ?? "—"} />
      <Stat label="Total" value={g.total !== null ? String(g.total) : "—"} />
      <Stat label="Model prediction" value={g.modelLine} tone="text-lime" />
      <Stat label="Model total" value={g.modelTotal.toFixed(1)} />
    </div>
    <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(260px,1.1fr)]">
      <TeamColumn side={g.away} label="Away" />
      <TeamColumn side={g.home} label="Home" />
      <div className="space-y-3">
        {rec ? <div className="rounded-xl border border-[#3b4a2c] bg-[#182017] p-3">
          <p className="text-[9px] font-bold uppercase tracking-wider text-lime">Recommended bet</p>
          <p className="mt-1 text-base font-extrabold text-white">{rec.label} <span className="text-sm font-semibold text-muted">{americanText(rec.american)}</span></p>
          <p className="text-[10px] text-muted">Best sportsbook: <span className="text-white">{rec.book.name}</span>{rec.edgePoints !== null && rec.kind !== "moneyline" ? ` · edge ${rec.edgePoints > 0 ? "+" : ""}${rec.edgePoints}` : ""} · confidence {rec.confidence}%</p>
        </div> : <div className="rounded-xl border border-line bg-[#0e1416] p-3 text-[11px] text-muted">No bet on this game clears the model at current prices. Pass, or see the best bets below.</div>}
        {rec && <ModelConfidenceCard pick={rec} />}
        <p className="text-[10px] text-muted">Home win probability (stat model): {pctText(g.homeWinProbability, 0)}</p>
      </div>
    </div>
    {g.reasons.length > 0 && <div className="mt-4"><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Reasoning</p><ul className="mt-1.5 grid gap-1 text-[11px] text-[#c9d2cf] sm:grid-cols-2">{g.reasons.map((reason) => <li key={reason}>• {reason}</li>)}</ul></div>}
    {rec && rec.comparison.length > 0 && <div className="mt-4"><p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">Sportsbook comparison · {rec.label}</p><SportsbookComparisonCard quotes={rec.comparison} retired={retired} /></div>}
  </div>;
}
