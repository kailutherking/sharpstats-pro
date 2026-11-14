import type { BankrollOverview } from "./simTypes";

export type RewardKind =
  | "daily_login" | "live_game" | "stats_view" | "injury_view" | "odds_view"
  | "player_research" | "prop_research" | "market_tool" | "follow";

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

export interface Mission {
  key: string;
  title: string;
  description: string;
  kind: RewardKind;
  target: number;
  reward: number;
  progress: number;
  completed: boolean;
}

export interface RewardEntry { id: string; kind: RewardKind | "mission"; label: string; league: string | null; amount: number; createdAt: string }

export interface RewardsSummary {
  day: string;
  timeZone: string;
  resetsAt: string;
  earnedToday: number;
  lifetimeEarned: number;
  lifetimeRewards: number;
  activities: RewardActivity[];
  missions: Mission[];
  history: RewardEntry[];
  bankroll: BankrollOverview;
}

/** Pushed on the personal realtime stream when research earns bankroll. */
export interface RewardEvent { awards: Array<{ kind: RewardKind | "mission"; label: string; amount: number }>; bankroll: BankrollOverview }
