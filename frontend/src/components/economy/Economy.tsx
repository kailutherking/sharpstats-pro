import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Circle, Coins, Gift, X } from "lucide-react";
import { api } from "../../lib/api";
import type { RewardEvent, RewardKind, RewardsSummary } from "../../lib/rewardTypes";

export const usd = (value: number) => `${value < 0 ? "-" : ""}$${Math.abs(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const wholeUsd = (value: number) => `$${Math.round(value).toLocaleString()}`;

/** Shared rewards query. Fetching it also records the daily login reward on the server. */
export function useRewards(enabled = true) {
  return useQuery<RewardsSummary>({ queryKey: ["rewards"], queryFn: api.rewards, enabled, staleTime: 30_000, refetchInterval: 60_000 });
}

/** Where each reward is earned, for links from the rewards list. */
export const REWARD_PAGE: Record<RewardKind, string> = {
  daily_login: "Overview", live_game: "Live games", stats_view: "Stats", injury_view: "Injury report", odds_view: "Odds screen",
  player_research: "Stats", prop_research: "Live games", market_tool: "Market lab", follow: "Stats",
};

const HOW: Record<RewardKind, string> = {
  daily_login: "Open SharpStats each day",
  live_game: "Open one of today's games",
  stats_view: "Load league stats",
  injury_view: "Check the injury report",
  odds_view: "Load the odds board",
  player_research: "Open a player profile",
  prop_research: "Open a prop's price history or live tracker",
  market_tool: "Run the +EV or arbitrage scanner, or Market lab",
  follow: "Star a team or player in Stats",
};

export function resetIn(resetsAt: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((new Date(resetsAt).getTime() - now) / 60_000));
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
}

/** Toasts for rewards pushed on the realtime stream (see NotificationCenter). */
export function RewardToasts() {
  const [items, setItems] = useState<Array<{ id: number; label: string; amount: number }>>([]);
  useEffect(() => {
    let next = 0;
    const onReward = (event: Event) => {
      const detail = (event as CustomEvent<RewardEvent>).detail;
      const added = (detail?.awards ?? []).map((award) => ({ id: ++next + Date.now(), label: award.label, amount: award.amount }));
      if (!added.length) return;
      setItems((current) => [...current, ...added].slice(-3));
      for (const item of added) setTimeout(() => setItems((current) => current.filter((existing) => existing.id !== item.id)), 6000);
    };
    window.addEventListener("sharpstats:reward", onReward);
    return () => window.removeEventListener("sharpstats:reward", onReward);
  }, []);
  if (!items.length) return null;
  return <div aria-live="polite" className="fixed left-1/2 top-20 z-[60] flex w-[min(92vw,360px)] -translate-x-1/2 flex-col gap-2">
    {items.map((item) => <div key={item.id} className="flex items-center gap-3 rounded-xl border border-[#3b4a2c] bg-[#1a2118] px-4 py-3 text-xs shadow-2xl">
      <Coins size={16} className="shrink-0 text-lime" />
      <span className="min-w-0 flex-1 truncate text-[#d6e6c0]">{item.label}</span>
      <span className="font-display text-sm font-bold text-lime">+{wholeUsd(item.amount)}</span>
      <button type="button" aria-label="Dismiss" onClick={() => setItems((current) => current.filter((existing) => existing.id !== item.id))} className="text-muted hover:text-white"><X size={13} /></button>
    </div>)}
  </div>;
}

export function DailyMissions({ rewards, onGo }: { rewards: RewardsSummary | undefined; onGo: (page: string) => void }) {
  if (!rewards) return <p className="text-xs text-muted">Loading today's missions…</p>;
  const done = rewards.missions.filter((mission) => mission.completed).length;
  return <div>
    <div className="mb-3 flex items-center justify-between text-[11px] text-muted"><span>{done} of {rewards.missions.length} complete</span><span>Resets in {resetIn(rewards.resetsAt)} (midnight ET)</span></div>
    <ul className="space-y-2">{rewards.missions.map((mission) => <li key={mission.key}>
      <button type="button" onClick={() => onGo(REWARD_PAGE[mission.kind])} disabled={mission.completed} className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left ${mission.completed ? "border-[#3b4a2c] bg-[#182017]" : "border-line bg-[#0e1416] hover:border-[#536048]"}`}>
        {mission.completed ? <CheckCircle2 size={17} className="shrink-0 text-lime" /> : <Circle size={17} className="shrink-0 text-muted" />}
        <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-white">{mission.title}</span><span className="mt-0.5 block text-[10px] text-muted">{mission.completed ? "Completed" : `${mission.progress} / ${mission.target} · ${mission.description}`}</span></span>
        <span className={`text-xs font-bold ${mission.completed ? "text-muted line-through" : "text-lime"}`}>+{wholeUsd(mission.reward)}</span>
      </button>
    </li>)}</ul>
  </div>;
}

/** Today's earning limits per activity. */
export function RewardActivities({ rewards, onGo }: { rewards: RewardsSummary; onGo: (page: string) => void }) {
  return <ul className="divide-y divide-line">{rewards.activities.map((activity) => {
    const full = activity.rewardsToday >= activity.maxPerDay;
    return <li key={activity.kind}>
      <button type="button" onClick={() => onGo(REWARD_PAGE[activity.kind])} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-white/[0.02]">
        <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-white">{activity.label}</span><span className="mt-0.5 block text-[10px] text-muted">{HOW[activity.kind]} · {wholeUsd(activity.amount)}{activity.maxPerDay > 1 ? ` each, up to ${activity.maxPerDay} a day` : " once a day"}</span></span>
        <span className="text-right"><span className={`block text-xs font-bold ${full ? "text-muted" : "text-lime"}`}>{wholeUsd(activity.earnedToday)} / {wholeUsd(activity.maxDaily)}</span><span className="block text-[10px] text-muted">{full ? "Done for today" : `${activity.rewardsToday}/${activity.maxPerDay} today`}</span></span>
      </button>
    </li>;
  })}</ul>;
}

export function RewardHistory({ rewards }: { rewards: RewardsSummary }) {
  if (!rewards.history.length) return <p className="px-5 py-8 text-center text-xs text-muted">No rewards yet. Research a game, a player or the odds board to start earning.</p>;
  return <ul className="divide-y divide-line">{rewards.history.map((entry) => <li key={entry.id} className="flex items-center gap-3 px-5 py-3 text-xs">
    <Gift size={14} className="shrink-0 text-lime" />
    <span className="min-w-0 flex-1"><span className="block truncate text-white">{entry.label}</span><span className="block text-[10px] text-muted">{new Date(entry.createdAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}{entry.league ? ` · ${entry.league.toUpperCase()}` : ""}</span></span>
    <span className="font-semibold text-lime">+{usd(entry.amount)}</span>
  </li>)}</ul>;
}
