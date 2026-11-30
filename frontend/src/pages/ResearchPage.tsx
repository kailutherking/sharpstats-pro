import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, BrainCircuit, Calculator, Compass, Flame, HeartPulse, LineChart, Radio, Scale, Target, Trophy, Zap } from "lucide-react";
import { api } from "../lib/api";
import { BadgeIcon } from "../components/social/socialUi";
import { ResearchLevelCard, ResearchLog, ResearchObjectives, RewardActivities, StreakCard, useRewards, usd } from "../components/economy/Economy";

/** Badges that measure research itself (betting and community badges live on the Community profile). */
const RESEARCH_BADGES = ["first_session", "on_a_roll", "injury_analyst", "line_watcher", "price_shopper", "film_room", "prop_scout", "trend_spotter", "full_desk", "centurion", "iron_researcher"];

const TOOLS: Array<{ page: string; title: string; body: string; credit: string; icon: ReactNode }> = [
  { page: "Injury report", title: "Review injuries", body: "Who's out, how much it moves each team, and status changes.", credit: "$25 credit · objective", icon: <HeartPulse size={17} /> },
  { page: "Odds screen", title: "Analyze line movement", body: "Opening vs current prices, steam and sharp-book moves.", credit: "$25 credit · objective", icon: <LineChart size={17} /> },
  { page: "Odds screen", title: "Compare sportsbook prices", body: "Open a game to see every book's price side by side.", credit: "$25 credit · objective", icon: <Scale size={17} /> },
  { page: "Stats", title: "Review team trends", body: "Form, home/away splits and betting trends on team pages.", credit: "$25 credit · objective", icon: <Trophy size={17} /> },
  { page: "Live games", title: "Review live games", body: "Scores, win probability, live lines and player trackers.", credit: "$100 credit · up to 5 a day", icon: <Radio size={17} /> },
  { page: "Games of the Day", title: "Games of the Day", body: "Each league's best game and best bets from the Best Bet engine.", credit: "Model picks", icon: <Flame size={17} /> },
  { page: "Market lab", title: "Run a market scan", body: "+EV and arbitrage scanners, consensus and portfolio risk.", credit: "$25 credit a day", icon: <BrainCircuit size={17} /> },
  { page: "Parlay builder", title: "Parlay math", body: "Combined odds, implied probability and payout.", credit: "Calculator", icon: <Zap size={17} /> },
  { page: "Pick analysis", title: "Size a position", body: "Edge, expected value and fractional-Kelly sizing.", credit: "Calculator", icon: <Calculator size={17} /> },
];

/** Workspace → Research: the research hub. Objectives, progress, research badges and the research log. */
export function ResearchPage({ onGo }: { onGo: (page: string) => void }) {
  const rewards = useRewards();
  const achievements = useQuery({ queryKey: ["achievements"], queryFn: api.achievements, staleTime: 60_000 });
  const data = rewards.data;
  const badges = (achievements.data?.badges ?? []).filter((badge) => RESEARCH_BADGES.includes(badge.key))
    .sort((a, b) => Number(b.earned) - Number(a.earned) || b.progress / b.target - a.progress / a.target);
  return <section>
    <div className="mb-7"><p className="mb-2 text-[10px] font-bold tracking-[0.17em] text-lime">WORKSPACE</p><h2 className="font-display text-2xl font-extrabold">Research</h2><p className="mt-1.5 max-w-2xl text-sm text-muted">Good bets start with good research. Work through the daily objectives, build your streak and level up as a researcher. Research credits fund your Research Bankroll: practice funds for testing your reads, never real money.</p></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <ResearchLevelCard rewards={data} onProfile={() => onGo("Community")} />
      <StreakCard rewards={data} />
      <Tile label="Credits today" value={data ? `+${usd(data.earnedToday)}` : "—"} note={data ? `${data.session.actionsToday} research action${data.session.actionsToday === 1 ? "" : "s"} · ${data.session.done}/${data.session.total} objectives` : "Loading…"} />
      <Tile label="Research Bankroll" value={data ? usd(data.bankroll.available) : "—"} note={data ? `available · ${usd(data.lifetimeEarned)} earned through research` : ""} />
    </div>
    <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="rounded-2xl border border-line bg-panel p-5"><div className="mb-4"><div className="flex items-center gap-2"><Target size={16} className="text-lime" /><p className="text-sm font-semibold">Daily research objectives</p></div><p className="mt-1 text-[11px] text-muted">The pre-game workflow sharp bettors run every day.</p></div><ResearchObjectives rewards={data} onGo={onGo} /></div>
      <div className="rounded-2xl border border-line bg-panel p-5"><div className="mb-4 flex items-center justify-between"><div><div className="flex items-center gap-2"><Award size={16} className="text-lime" /><p className="text-sm font-semibold">Research badges</p></div><p className="mt-1 text-[11px] text-muted">Milestones in your research practice. Each adds XP.</p></div><button type="button" onClick={() => onGo("Community")} className="text-[11px] font-semibold text-lime">All badges →</button></div>
        {achievements.isLoading ? <p className="text-xs text-muted">Loading badges…</p> : <ul className="grid gap-2 sm:grid-cols-2">{badges.map((badge) => <li key={badge.key} className={`flex items-start gap-3 rounded-xl border p-3 ${badge.earned ? "border-[#3b4a2c] bg-[#182017]" : "border-line bg-[#0e1416]"}`}>
          <span className={`mt-0.5 rounded-lg p-1.5 ${badge.earned ? "bg-lime/15 text-lime" : "bg-[#1b2428] text-muted"}`}><BadgeIcon icon={badge.icon} size={15} /></span>
          <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-white">{badge.name}</span><span className="block text-[10px] leading-snug text-muted">{badge.description}</span>
            {badge.earned ? <span className="mt-1 block text-[10px] font-semibold text-lime">Earned · +{badge.xp} XP</span> : <><span className="mt-1.5 block h-1 rounded-full bg-[#252e31]"><span className="block h-full rounded-full bg-lime/70" style={{ width: `${Math.max(4, (badge.progress / badge.target) * 100)}%` }} /></span><span className="mt-1 block text-[10px] text-muted">{badge.progress}/{badge.target} · +{badge.xp} XP</span></>}
          </span>
        </li>)}</ul>}
      </div>
    </div>
    <p className="mb-3 mt-6 text-sm font-semibold">Research tools</p>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{TOOLS.map((tool) => <button key={tool.title} type="button" onClick={() => onGo(tool.page)} className="rounded-2xl border border-line bg-panel p-4 text-left hover:border-[#536048]">
      <div className="flex items-center justify-between"><span className="rounded-lg bg-lime/10 p-2 text-lime">{tool.icon}</span><span className="text-[10px] font-semibold text-lime">{tool.credit}</span></div>
      <p className="mt-3 text-sm font-semibold text-white">{tool.title}</p><p className="mt-1 text-[11px] leading-relaxed text-muted">{tool.body}</p>
    </button>)}</div>
    <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="overflow-hidden rounded-2xl border border-line bg-panel"><div className="border-b border-line px-5 py-4"><p className="text-sm font-semibold">Research credits</p><p className="mt-1 text-[11px] text-muted">What each research action earns, and today's limits.</p></div>{data ? <RewardActivities rewards={data} onGo={onGo} /> : <p className="px-5 py-8 text-center text-xs text-muted">Loading…</p>}</div>
      <div className="overflow-hidden rounded-2xl border border-line bg-panel"><div className="border-b border-line px-5 py-4"><p className="text-sm font-semibold">Research log</p><p className="mt-1 text-[11px] text-muted">A dated record of your research and the credits it earned.</p></div>{data ? <ResearchLog rewards={data} /> : <p className="px-5 py-8 text-center text-xs text-muted">Loading…</p>}</div>
    </div>
    {rewards.error && <p className="mt-4 rounded-xl border border-rose-900/60 bg-rose-950/30 px-4 py-3 text-xs text-rose-300">{rewards.error instanceof Error ? rewards.error.message : "Research progress is unavailable."}</p>}
    <p className="mt-4 text-[10px] text-[#69757a]"><Compass size={11} className="mr-1 inline" />Credits are recorded when the research data actually loads, once per item per day; days reset at midnight US Eastern.</p>
  </section>;
}

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return <div className="rounded-xl border border-line bg-[#0e1416] p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-muted">{label}</p><p className="mt-1 font-display text-2xl font-bold">{value}</p><p className="mt-1 text-[10px] text-muted">{note}</p></div>;
}
