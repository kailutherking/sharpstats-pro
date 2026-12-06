import type { BankrollOverview } from "./simTypes";

export type RewardKind =
  | "daily_login" | "live_game" | "stats_view" | "injury_view" | "odds_view"
  | "player_research" | "prop_research" | "market_tool" | "follow"
  | "line_movement" | "book_compare" | "team_research";

export interface RewardActivity {
  kind: RewardKind;
  label: string;
  amount: number;
  maxPerDay: number;
  maxDaily: number;
  rewardsToday: number;
  earnedToday: number;
  activityToday: number;
}

export interface Objective {
  key: string;
  title: string;
  description: string;
  kind: RewardKind;
  target: number;
  reward: number;
  progress: number;
  completed: boolean;
}

export interface RewardEntry { id: string; kind: RewardKind | "mission" | "streak"; label: string; league: string | null; amount: number; createdAt: string }

export interface RewardsSummary {
  day: string;
  timeZone: string;
  resetsAt: string;
  earnedToday: number;
  lifetimeEarned: number;
  lifetimeRewards: number;
  researchActions: number;
  activities: Array<RewardActivity>;
  objectives: Array<Objective>;
  session: { done: number; total: number; complete: boolean; bonus: number; actionsToday: number };
  streak: { current: number; best: number; researchedToday: boolean; week: Array<{ date: string; researched: boolean }>; nextMilestone: number | null; nextBonus: number | null };
  progression: { xp: number; level: number; rank: string; current: number; next: number; nextRank: { name: string; level: number } | null };
  history: Array<RewardEntry>;
  bankroll: BankrollOverview;
}

/** Pushed on the personal realtime stream when research earns bankroll. */
export interface RewardEvent { awards: Array<{ kind: RewardKind | "mission" | "streak"; label: string; amount: number }>; bankroll: BankrollOverview }
