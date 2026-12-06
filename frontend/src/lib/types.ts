/** This browser's anonymous profile (no account, no email). */
export interface User {
  id: number;
  username: string;
  created_at?: string;
}

export type BetResult = "pending" | "win" | "loss" | "push";

export interface Bet {
  id: number;
  sport: string;
  league: string;
  event: string;
  bet_type: string;
  team_player: string;
  odds: number | string;
  stake: number | string;
  result: BetResult;
  profit_loss: number | string;
  sportsbook: string;
  bet_date: string;
  closing_odds?: number | string | null;
  market_key?: string;
  selection?: string;
  line_value?: number | string | null;
  event_id?: string | null;
  notes?: string;
  source?: BetSource;
  /** Cancelled before the start; the stake was refunded. */
  cancelled?: boolean;
}

export interface Summary {
  daily_pl: string;
  weekly_pl: string;
  monthly_pl: string;
  total_pl: string;
  settled_stake: string;
  wins: string;
  decisions: string;
  active_bets: string;
  average_odds: string;
  clv_pct: string;
  risk_exposure: string;
  roi: number;
  win_rate: number;
  settled_bets: number;
  total_bets: number;
  longest_win_streak: number;
  current_streak: { type: "win" | "loss"; length: number } | null;
  biggest_win: BetExtreme | null;
  biggest_loss: BetExtreme | null;
  best_sport: BestGroup | null;
  best_market: BestGroup | null;
  best_sportsbook: BestGroup | null;
  /** Research rewards earned, all time (simulated bankroll economy). */
  rewards_earned: number;
  /** Bankroll not reserved by open wagers. */
  available: number;
  bankroll: { starting_bankroll: string; current_bankroll: string; unit_size: string };
}

export interface BetExtreme { amount: number; event: string; date: string }
export interface BestGroup { name: string; profit_loss: number; decisions: number; win_rate: number }

/** Every wager comes from the simulated bet slip and is graded automatically. "manual" remains only for archived history. */
export type BetSource = "manual" | "simulated";

export interface Performance {
  bySport: Array<GroupMetric>;
  byBook: Array<GroupMetric>;
  byType: Array<GroupMetric>;
  byLeague: Array<GroupMetric>;
  monthly: Array<{ month: string; profit_loss: string }>;
  daily: Array<{ day: string; profit_loss: string }>;
}

export interface GroupMetric {
  name: string;
  decisions: string;
  wins: string;
  profit_loss: string;
}

export interface Bankroll {
  starting_bankroll: string;
  current_bankroll: string;
  unit_size: string;
}

export interface ResearchQuote {
  sport: string;
  event: string;
  eventId: string;
  commenceTime: string;
  sportsbook: string;
  market: string;
  point?: number;
  outcome: string;
  decimalOdds: number;
  impliedProbability: number;
  fairProbability: number | null;
  bookCount: number;
  expectedValue: number | null;
  calibratedProbability: number | null;
  modelStatus: "trained" | "insufficient_history";
  previousOdds: number | null;
  movement: number | null;
}

export interface ResearchData {
  source: string;
  sport: string;
  includeProps: boolean;
  lineCount: number;
  quotes: Array<ResearchQuote>;
  lines: Array<ResearchQuote>;
  arbitrage: Array<{
    event: string;
    market: string;
    point: number | null;
    overround: number;
    legs: Array<{ outcome: string; sportsbook: string; odds: number; stakeFraction: number }>;
  }>;
  model: {
    algorithm: string;
    status: "trained" | "insufficient_history";
    sampleSize: number;
    minimumSampleSize: number;
    brierScore: number | null;
  };
}

export interface OddsMovement {
  event_id: string;
  sport: string;
  event: string;
  market: string;
  point: string | null;
  outcome: string;
  sportsbook: string;
  opening_odds: string;
  high_odds: string;
  latest_odds: string;
  observations: string;
}
