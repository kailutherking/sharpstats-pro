import type { Request } from "express";

/** The profile behind this request: a signed-in account, or the anonymous profile for its device ID (see middleware/profile.ts). */
export interface ProfileUser {
  id: number;
  username: string;
  deviceHash: string;
  /** True only when the request carried a valid account session. */
  account: boolean;
  role: "user" | "admin";
}

export type ProfileRequest = Request & { user?: ProfileUser };

export interface BetRow {
  id: number;
  user_id: number;
  sport: string;
  league: string;
  event: string;
  bet_type: string;
  team_player: string;
  odds: string;
  stake: string;
  result: "pending" | "win" | "loss" | "push";
  profit_loss: string;
  sportsbook: string;
  bet_date: string;
  closing_odds: string | null;
  market_key: string;
  selection: string;
  line_value: string | null;
  event_id: string | null;
  graded_at: string | null;
  notes: string;
  created_at: string;
}
