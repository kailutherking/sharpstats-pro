import type { ReactNode } from "react";
import { BrainCircuit, Calculator, Compass, Flame, HeartPulse, Radio, Target, Trophy, Zap } from "lucide-react";
import { DailyMissions, RewardActivities, RewardHistory, useRewards, usd } from "../components/economy/Economy";

const TOOLS: Array<{ page: string; title: string; body: string; reward: string; icon: ReactNode }> = [
  { page: "Live games", title: "Live games", body: "Scores, win probability, live lines and player prop trackers.", reward: "$100 per game · 5 a day", icon: <Radio size={17} /> },
  { page: "Odds screen", title: "Odds screen", body: "Line shopping, movement, +EV and arbitrage across sportsbooks.", reward: "$25 a day · scanners $25", icon: <Compass size={17} /> },
  { page: "Stats", title: "Stats", body: "Leaders, player and team tables, profiles and comparisons.", reward: "$25 a day · players $25", icon: <Trophy size={17} /> },
  { page: "Injury report", title: "Injury report", body: "Every listed injury with estimated betting impact.", reward: "$25 a day", icon: <HeartPulse size={17} /> },
  { page: "Games of the Day", title: "Games of the Day", body: "Each league's best game and best bets, ranked by the Best Bet engine.", reward: "Model picks", icon: <Flame size={17} /> },
  { page: "Market lab", title: "Market lab", body: "Multi-book consensus, calibration and portfolio risk.", reward: "Counts as market tools", icon: <BrainCircuit size={17} /> },
  { page: "Parlay builder", title: "Parlay builder", body: "Combined odds, implied probability and payout math.", reward: "Calculator", icon: <Zap size={17} /> },
  { page: "Pick analysis", title: "Pick analysis", body: "Edge, expected value and fractional-Kelly sizing.", reward: "Calculator", icon: <Calculator size={17} /> },
];

/** Workspace → Research: every research tool, what it earns, today's missions and reward history. */
export function ResearchPage({ onGo }: { onGo: (page: string) => void }) {
  const rewards = useRewards();
  const data = rewards.data;
  return <section>
    <div className="mb-7"><p className="mb-2 text-[10px] font-bold tracking-[0.17em] text-lime">WORKSPACE</p><h2 className="font-display text-2xl font-extrabold">Research</h2><p className="mt-1.5 max-w-2xl text-sm text-muted">Research earns simulated bankroll you can wager on Make A Bet. It's a game currency: not real money, never withdrawable.</p></div>
    <div className="grid gap-3 sm:grid-cols-3">
      <Tile label="Earned today" value={data ? usd(data.earnedToday) : "—"} note={data ? `Resets at midnight ET` : "Loading…"} />
      <Tile label="Lifetime rewards" value={data ? usd(data.lifetimeEarned) : "—"} note={data ? `${data.lifetimeRewards} reward${data.lifetimeRewards === 1 ? "" : "s"}` : ""} />
      <Tile label="Available to wager" value={data ? usd(data.bankroll.available) : "—"} note={data ? `${usd(data.bankroll.currentBankroll)} bankroll · ${usd(data.bankroll.exposure)} in open bets` : ""} />
    </div>
    <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{TOOLS.map((tool) => <button key={tool.page} type="button" onClick={() => onGo(tool.page)} className="rounded-2xl border border-line bg-panel p-4 text-left hover:border-[#536048]">
      <div className="flex items-center justify-between"><span className="rounded-lg bg-lime/10 p-2 text-lime">{tool.icon}</span><span className="text-[10px] font-semibold text-lime">{tool.reward}</span></div>
      <p className="mt-3 text-sm font-semibold text-white">{tool.title}</p><p className="mt-1 text-[11px] leading-relaxed text-muted">{tool.body}</p>
    </button>)}</div>
    <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="rounded-2xl border border-line bg-panel p-5"><div className="mb-4 flex items-center gap-2"><Target size={16} className="text-lime" /><p className="text-sm font-semibold">Daily missions</p></div><DailyMissions rewards={data} onGo={onGo} /></div>
      <div className="overflow-hidden rounded-2xl border border-line bg-panel"><div className="border-b border-line px-5 py-4"><p className="text-sm font-semibold">Today's earning limits</p><p className="mt-1 text-[11px] text-muted">Each item pays once a day; live games pay up to five times.</p></div>{data ? <RewardActivities rewards={data} onGo={onGo} /> : <p className="px-5 py-8 text-center text-xs text-muted">Loading…</p>}</div>
    </div>
    <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-panel"><div className="border-b border-line px-5 py-4"><p className="text-sm font-semibold">Reward history</p><p className="mt-1 text-[11px] text-muted">Date, time, what you researched and what it earned.</p></div>{data ? <RewardHistory rewards={data} /> : <p className="px-5 py-8 text-center text-xs text-muted">Loading…</p>}</div>
    {rewards.error && <p className="mt-4 rounded-xl border border-rose-900/60 bg-rose-950/30 px-4 py-3 text-xs text-rose-300">{rewards.error instanceof Error ? rewards.error.message : "Rewards are unavailable."}</p>}
  </section>;
}

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return <div className="rounded-2xl border border-line bg-panel p-5"><p className="text-xs text-muted">{label}</p><p className="mt-3 font-display text-2xl font-bold">{value}</p><p className="mt-1 text-[10px] text-muted">{note}</p></div>;
}
