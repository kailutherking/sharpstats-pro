import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, BrainCircuit, Calculator, Compass, Flame, HeartPulse, LineChart, Radio, Scale, Target, Trophy, Zap } from "lucide-react";
import { api } from "../lib/api";
import { useNavStore } from "../lib/navStore";
import { QueryError } from "../components/QueryError";
import { BadgeIcon } from "../components/social/socialUi";
import { ResearchLevelCard, ResearchLog, ResearchObjectives, RewardActivities, StreakCard, useRewards, usd } from "../components/economy/Economy";
import { LoadingBlock } from "../components/stats/StatsUi";

/** Badges that measure research itself (betting and community badges live on the Community profile). */
const RESEARCH_BADGES = new Set<string>(["first_session", "on_a_roll", "injury_analyst", "line_watcher", "price_shopper", "film_room", "prop_scout", "trend_spotter", "full_desk", "centurion", "iron_researcher"]);

const TOOLS: Array<{ page: string; title: string; body: string; credit: string; icon: ReactNode }> = [
  { page: "Injury report", title: "Review injuries", body: "Who's out, how much it moves each team, and status changes.", credit: "$25 credit · objective", icon: <HeartPulse size={17} /> },
  { page: "Odds screen", title: "Analyze line movement", body: "Opening vs current prices, steam and sharp-book moves.", credit: "$25 credit · objective", icon: <LineChart size={17} /> },
  { page: "Odds screen", title: "Compare sportsbook prices", body: "Open a game to see every book's price side by side.", credit: "$25 credit · objective", icon: <Scale size={17} /> },
  { page: "Stats", title: "Review team trends", body: "Form, home/away splits and betting trends on team pages.", credit: "$25 credit · objective", icon: <Trophy size={17} /> },
  { page: "Live games", title: "Review live games", body: "Scores, win probability, live lines and player trackers.", credit: "$100 credit · up to 5 a day", icon: <Radio size={17} /> },
  { page: "Games of the Day", title: "View Games of the Day", body: "Compare each league's featured game and model picks.", credit: "Model picks", icon: <Flame size={17} /> },
  { page: "Market lab", title: "Run a market scan", body: "+EV and arbitrage scanners, consensus and portfolio risk.", credit: "$25 credit a day", icon: <BrainCircuit size={17} /> },
  { page: "Parlay builder", title: "Calculate parlay odds", body: "Combined odds, implied probability and payout.", credit: "Calculator", icon: <Zap size={17} /> },
  { page: "Pick analysis", title: "Size a position", body: "Edge, expected value and fractional-Kelly sizing.", credit: "Calculator", icon: <Calculator size={17} /> },
];

/** Workspace → Research: the research hub. Objectives, progress, research badges and the research log. */
export function ResearchPage({ onGo }: { onGo: (page: string) => void }) {
  const go = useNavStore((state) => state.go);
  const openProfile = () => go("Community", { community: { tab: "profile" } });
  const rewards = useRewards();
  const achievements = useQuery({ queryKey: ["achievements"], queryFn: api.achievements, staleTime: 60_000 });
  const data = rewards.data;
  const badges = (achievements.data?.badges ?? []).filter((badge) => RESEARCH_BADGES.has(badge.key))
    .sort((a, b) => Number(b.earned) - Number(a.earned) || b.progress / b.target - a.progress / a.target);
  return <section>
    <div className="mb-7"><p className="mb-2 text-xs font-bold tracking-wide text-accent uppercase">Workspace</p><h2 className="font-display text-2xl font-extrabold">Research</h2><p className="mt-1.5 max-w-[55ch] text-sm leading-normal text-muted">Good bets start with good research. Work through the daily objectives, build your streak and level up as a researcher. Research credits fund your Research Bankroll, where you track how your reads perform.</p></div>
    {data ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <ResearchLevelCard rewards={data} onProfile={openProfile} />
      <StreakCard rewards={data} />
      <Tile label="Credits today" value={`+${usd(data.earnedToday)}`} note={`${data.session.done} of ${data.session.total} daily objectives complete`} />
      <Tile label="Research Bankroll" value={usd(data.bankroll.available)} note={`available · ${usd(data.lifetimeEarned)} earned through research`} />
    </div> : rewards.isError ? <QueryError message="Couldn’t load research progress." onRetry={() => void rewards.refetch()} /> : <LoadingBlock label="Loading research progress…" />}
    <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {data && <div className="rounded-2xl border border-line bg-panel p-5"><div className="mb-4"><div className="flex items-center gap-2"><Target size={16} className="text-accent" /><p className="text-sm font-semibold">Daily research objectives</p></div><p className="mt-1 text-[11px] text-muted">Complete objectives to earn research credits.</p></div><ResearchObjectives rewards={data} onGo={onGo} /></div>}
      <div className="rounded-2xl border border-line bg-panel p-5"><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><div className="flex items-center gap-2"><Award size={16} className="text-accent" /><p className="text-sm font-semibold">Research badges</p></div><p className="mt-1 text-[11px] text-muted">Milestones in your research. Each adds XP.</p></div><button type="button" onClick={openProfile} className="text-[11px] font-semibold text-accent">View all badges <span aria-hidden="true" className="inline-block rtl:-scale-x-100">→</span></button></div>
        {achievements.isLoading ? <LoadingBlock label="Loading research badges…" /> : achievements.isError && !achievements.data ? <QueryError message="Couldn’t load research badges." onRetry={() => void achievements.refetch()} /> : badges.length ? <ul className="grid gap-2 sm:grid-cols-2">{badges.map((badge) => <li key={badge.key} className={`flex items-start gap-3 rounded-xl border p-3 ${badge.earned ? "border-accent-border bg-accent-subtle" : "border-line bg-surface-inset"}`}>
          <span className={`mt-0.5 rounded-lg p-1.5 ${badge.earned ? "bg-accent-subtle text-accent" : "bg-surface-muted text-muted"}`}><BadgeIcon icon={badge.icon} size={15} /></span>
          <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-foreground">{badge.name}</span><span className="block text-xs leading-normal text-muted">{badge.description}</span>
            {badge.earned ? <span className="mt-1 block text-xs font-semibold text-accent">Earned · +{badge.xp} XP</span> : <><span className="mt-1.5 block h-1 rounded-full bg-surface-muted"><span className="block h-full rounded-full bg-accent" style={{ width: `${Math.max(4, (badge.progress / badge.target) * 100)}%` }} /></span><span className="mt-1 block text-xs tabular-nums text-muted">{badge.progress}/{badge.target} · +{badge.xp} XP</span></>}
          </span>
        </li>)}</ul> : <p className="text-sm text-muted">No research badges are available yet.</p>}
      </div>
    </div>
    <p className="mb-3 mt-6 text-sm font-semibold">Research tools</p>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{TOOLS.map((tool) => <button key={tool.title} type="button" onClick={() => onGo(tool.page)} className="rounded-2xl border border-line bg-panel p-4 text-left hover:border-accent-border">
      <div className="flex items-center justify-between"><span className="rounded-lg bg-accent-subtle p-2 text-accent">{tool.icon}</span><span className="text-[10px] font-semibold text-accent">{tool.credit}</span></div>
      <p className="mt-3 text-sm font-semibold text-foreground">{tool.title}</p><p className="mt-1 text-[11px] leading-relaxed text-muted">{tool.body}</p>
    </button>)}</div>
    {data && <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="overflow-hidden rounded-2xl border border-line bg-panel"><div className="border-b border-line px-5 py-4"><p className="text-sm font-semibold">Research credits</p><p className="mt-1 text-[11px] text-muted">What each research action earns, and today&apos;s limits.</p></div><RewardActivities rewards={data} onGo={onGo} /></div>
      <div className="overflow-hidden rounded-2xl border border-line bg-panel"><div className="border-b border-line px-5 py-4"><p className="text-sm font-semibold">Research log</p><p className="mt-1 text-[11px] text-muted">A dated record of your research and the credits it earned.</p></div><ResearchLog rewards={data} /></div>
    </div>}
    <p className="mt-4 text-[10px] text-muted"><Compass size={11} className="mr-1 inline" />Credits are recorded when the research data actually loads, once per item per day; days reset at midnight US Eastern.</p>
  </section>;
}

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return <div className="rounded-xl border border-line bg-surface-inset p-3"><p className="text-xs font-bold uppercase tracking-wide text-muted">{label}</p><p className="mt-1 font-display text-2xl font-bold tabular-nums">{value}</p><p className="mt-1 text-xs text-muted">{note}</p></div>;
}
