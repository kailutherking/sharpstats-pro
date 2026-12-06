import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, CheckCircle2, Circle, Flame, NotebookPen, Sparkles, TrendingUp, X } from "lucide-react";
import { api } from "../../lib/api";
import type { RewardEvent, RewardKind, RewardsSummary } from "../../lib/rewardTypes";

/**
 * Research progression UI. Vocabulary: research credits (fund the Research Bankroll, a virtual balance),
 * daily research objectives, research streak, research level and rank, research log.
 */

export const usd = (value: number) => `${value < 0 ? "-" : ""}$${Math.abs(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const wholeUsd = (value: number) => `$${Math.round(value).toLocaleString()}`;

/** Shared research-progress query. Fetching it also records the daily check-in on the server. */
export function useRewards(enabled = true) {
  return useQuery<RewardsSummary>({ queryKey: ["rewards"], queryFn: api.rewards, enabled, staleTime: 30_000, refetchInterval: 60_000 });
}

/** Where each research action happens, for links from objectives and the activity list. */
export const REWARD_PAGE: Record<RewardKind, string> = {
  daily_login: "Overview", live_game: "Live games", stats_view: "Stats", injury_view: "Injury report", odds_view: "Odds screen",
  player_research: "Stats", prop_research: "Odds screen", market_tool: "Market lab", follow: "Stats",
  line_movement: "Odds screen", book_compare: "Odds screen", team_research: "Stats",
};

const HOW: Record<RewardKind, string> = {
  daily_login: "Open SharpStats",
  live_game: "Open one of today's games",
  stats_view: "Load league stats",
  injury_view: "Review the injury report",
  odds_view: "Load the odds board",
  player_research: "Open a player profile",
  prop_research: "Open a prop's price history or live tracker",
  market_tool: "Run the +EV or arbitrage scanner, or Market lab",
  follow: "Star a team or player in Stats",
  line_movement: "Open Line movement or a market's price history",
  book_compare: "Open a game on the Odds screen",
  team_research: "Open a team page in Stats",
};

export function resetIn(resetsAt: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((new Date(resetsAt).getTime() - now) / 60_000));
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
}

/** Research credit notifications pushed on the realtime stream (see NotificationCenter). */
export function RewardToasts() {
  const [items, setItems] = useState<Array<{ id: number; kind: string; label: string; amount: number }>>([]);
  useEffect(() => {
    let next = 0;
    const onReward = (event: Event) => {
      const detail = (event as CustomEvent<RewardEvent>).detail;
      const added = (detail?.awards ?? []).map((award) => ({ id: ++next + Date.now(), kind: award.kind, label: award.label, amount: award.amount }));
      if (!added.length) { return; }
      setItems((current) => [...current, ...added].slice(-3));
      for (const item of added) { setTimeout(() => setItems((current) => current.filter((existing) => existing.id !== item.id)), 6000); }
    };
    window.addEventListener("sharpstats:reward", onReward);
    return () => window.removeEventListener("sharpstats:reward", onReward);
  }, []);
  if (!items.length) { return null; }
  return <div aria-live="polite" className="fixed left-1/2 top-20 z-[60] flex w-[min(92vw,380px)] -translate-x-1/2 flex-col gap-2">
    {items.map((item) => {
      const Icon = item.kind === "streak" ? Flame : item.kind === "mission" ? CheckCircle2 : NotebookPen;
      const eyebrow = item.kind === "streak" ? "Streak milestone" : item.kind === "mission" ? "Objective complete" : "Research logged";
      return <div key={item.id} className="flex items-center gap-3 rounded-xl border border-[#3b4a2c] bg-[#1a2118] px-4 py-3 text-xs shadow-2xl">
        <Icon size={16} className="shrink-0 text-lime" />
        <span className="min-w-0 flex-1"><span className="block text-[9px] font-bold uppercase tracking-wider text-lime">{eyebrow}</span><span className="block truncate text-[#d6e6c0]">{item.label.replace(/^Objective complete: |^Objective: /, "")}</span></span>
        <span className="text-right"><span className="block font-display text-sm font-bold text-lime">+{wholeUsd(item.amount)}</span><span className="block text-[9px] text-muted">research credit</span></span>
        <button type="button" aria-label="Dismiss" onClick={() => setItems((current) => current.filter((existing) => existing.id !== item.id))} className="text-muted hover:text-white"><X size={13} /></button>
      </div>;
    })}
  </div>;
}

/** Today's research session: the six objectives of a pre-game workflow, with progress and credits. */
export function ResearchObjectives({ rewards, onGo }: { rewards: RewardsSummary | undefined; onGo: (page: string) => void }) {
  if (!rewards) { return <p className="text-xs text-muted">Loading today&apos;s objectives…</p>; }
  const { session } = rewards;
  return <div>
    <div className="mb-3">
      <div className="flex items-center justify-between text-[11px]"><span className="font-semibold text-white">{session.done} of {session.total} objectives complete</span><span className="text-muted">Resets in {resetIn(rewards.resetsAt)} (midnight ET)</span></div>
      <div className="mt-2 flex gap-1" aria-hidden>{rewards.objectives.map((objective) => <span key={objective.key} className={`h-1.5 flex-1 rounded-full ${objective.completed ? "bg-lime" : "bg-[#252e31]"}`} />)}</div>
    </div>
    <ul className="space-y-2">{rewards.objectives.map((objective) => <li key={objective.key}>
      <button type="button" onClick={() => onGo(REWARD_PAGE[objective.kind])} className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left ${objective.completed ? "border-[#3b4a2c] bg-[#182017]" : "border-line bg-[#0e1416] hover:border-[#536048]"}`}>
        {objective.completed ? <CheckCircle2 size={17} className="shrink-0 text-lime" /> : <Circle size={17} className="shrink-0 text-muted" />}
        <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-white">{objective.title}</span><span className="mt-0.5 block text-[10px] text-muted">{objective.completed ? "Done" : `${objective.progress}/${objective.target} · ${objective.description}`}</span></span>
        <span className={`text-xs font-bold ${objective.completed ? "text-muted" : "text-lime"}`}>{objective.completed ? "✓" : `+${wholeUsd(objective.reward)}`}</span>
      </button>
    </li>)}</ul>
    <p className={`mt-3 rounded-lg px-3 py-2 text-[11px] ${session.complete ? "bg-lime/10 text-lime" : "bg-[#0e1416] text-muted"}`}>{session.complete ? `Research session complete · +${wholeUsd(session.bonus)} session bonus earned` : `Complete all ${session.total} for a +${wholeUsd(session.bonus)} session bonus.`}</p>
  </div>;
}

/** Research streak: consecutive days with at least one research action, with this week's days. */
export function StreakCard({ rewards }: { rewards: RewardsSummary | undefined }) {
  if (!rewards) { return null; }
  const { streak } = rewards;
  const weekday = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "narrow" });
  return <div className="rounded-xl border border-line bg-[#0e1416] p-3">
    <div className="flex items-center justify-between"><p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted"><Flame size={13} className={streak.current ? "text-amber-300" : "text-muted"} />Research streak</p><p className="text-[10px] text-muted">Best {streak.best} day{streak.best === 1 ? "" : "s"}</p></div>
    <p className="mt-1 font-display text-2xl font-bold text-white">{streak.current} day{streak.current === 1 ? "" : "s"}</p>
    <div className="mt-2 grid grid-cols-7 gap-1 text-center">{streak.week.map((day) => <div key={day.date}><span className={`mx-auto block h-6 w-6 rounded-full border text-[10px] leading-[22px] ${day.researched ? "border-lime bg-lime/15 text-lime" : "border-line text-muted"}`}>{day.researched ? "✓" : ""}</span><span className="mt-0.5 block text-[9px] text-muted">{weekday(day.date)}</span></div>)}</div>
    <p className="mt-2 text-[10px] text-muted">{!streak.researchedToday ? (streak.current ? "Research today to keep your streak." : "Any research action starts a streak.") : streak.nextMilestone ? `${streak.nextMilestone - streak.current} more day${streak.nextMilestone - streak.current === 1 ? "" : "s"} to the ${streak.nextMilestone}-day milestone (+${wholeUsd(streak.nextBonus ?? 0)}).` : "Every milestone reached. Keep it going."}</p>
  </div>;
}

/** Research level and rank (shared with Community XP): research, objectives and bets all count. */
export function ResearchLevelCard({ rewards, onProfile }: { rewards: RewardsSummary | undefined; onProfile?: () => void }) {
  if (!rewards) { return null; }
  const { progression } = rewards;
  const pct = progression.next ? Math.min(100, (progression.current / progression.next) * 100) : 100;
  return <div className="rounded-xl border border-line bg-[#0e1416] p-3">
    <div className="flex items-center justify-between"><p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted"><TrendingUp size={13} className="text-lime" />Research level</p>{onProfile && <button type="button" onClick={onProfile} className="text-[10px] font-semibold text-lime">Badges →</button>}</div>
    <p className="mt-1 font-display text-2xl font-bold text-white">Level {progression.level} <span className="text-base text-lime">{progression.rank}</span></p>
    <div className="mt-2 h-1.5 rounded-full bg-[#252e31]"><div className="h-full rounded-full bg-lime" style={{ width: `${Math.max(3, pct)}%` }} /></div>
    <p className="mt-2 text-[10px] text-muted">{progression.current.toLocaleString()} / {progression.next.toLocaleString()} XP to level {progression.level + 1}{progression.nextRank ? ` · ${progression.nextRank.name} at level ${progression.nextRank.level}` : ""}</p>
  </div>;
}

/** Today's session results in one line of numbers. */
export function SessionSummary({ rewards }: { rewards: RewardsSummary }) {
  const tiles = [
    { label: "Research actions", value: String(rewards.session.actionsToday) },
    { label: "Objectives", value: `${rewards.session.done}/${rewards.session.total}` },
    { label: "Credits earned", value: `+${wholeUsd(rewards.earnedToday)}` },
  ];
  return <div className="grid grid-cols-3 gap-2">{tiles.map((tile) => <div key={tile.label} className="rounded-lg border border-line bg-[#0e1416] px-3 py-2"><p className="text-[9px] uppercase tracking-wider text-muted">{tile.label}</p><p className="mt-0.5 text-sm font-bold text-white">{tile.value}</p></div>)}</div>;
}

/** Every research action and the credit it earns, against today's limits. */
export function RewardActivities({ rewards, onGo }: { rewards: RewardsSummary; onGo: (page: string) => void }) {
  return <ul className="divide-y divide-line">{rewards.activities.map((activity) => {
    const full = activity.rewardsToday >= activity.maxPerDay;
    return <li key={activity.kind}>
      <button type="button" onClick={() => onGo(REWARD_PAGE[activity.kind])} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-white/[0.02]">
        <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-white">{activity.label}</span><span className="mt-0.5 block text-[10px] text-muted">{HOW[activity.kind]} · {wholeUsd(activity.amount)} credit{activity.maxPerDay > 1 ? `, up to ${activity.maxPerDay} a day` : ", once a day"}</span></span>
        <span className="text-right"><span className={`block text-xs font-bold ${full ? "text-muted" : "text-lime"}`}>{wholeUsd(activity.earnedToday)} / {wholeUsd(activity.maxDaily)}</span><span className="block text-[10px] text-muted">{full ? "Credited for today" : `${activity.rewardsToday}/${activity.maxPerDay} today`}</span></span>
      </button>
    </li>;
  })}</ul>;
}

/** Research log: a dated record of research done and credits earned. */
export function ResearchLog({ rewards, limit }: { rewards: RewardsSummary; limit?: number }) {
  const entries = limit ? rewards.history.slice(0, limit) : rewards.history;
  if (!entries.length) { return <p className="px-5 py-8 text-center text-xs text-muted">Your research log is empty. Review a live game, the injury report or line movement to log your first research.</p>; }
  return <ul className="divide-y divide-line">{entries.map((entry) => {
    const Icon = entry.kind === "streak" ? Flame : entry.kind === "mission" ? Award : entry.kind === "daily_login" ? Sparkles : NotebookPen;
    return <li key={entry.id} className="flex items-center gap-3 px-5 py-3 text-xs">
      <Icon size={14} className={`shrink-0 ${entry.kind === "streak" ? "text-amber-300" : "text-lime"}`} />
      <span className="min-w-0 flex-1"><span className="block truncate text-white">{entry.label.replace(/^Mission: /, "Objective: ")}</span><span className="block text-[10px] text-muted">{new Date(entry.createdAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}{entry.league ? ` · ${entry.league.toUpperCase()}` : ""}</span></span>
      <span className="font-semibold text-lime">+{usd(entry.amount)}</span>
    </li>;
  })}</ul>;
}
