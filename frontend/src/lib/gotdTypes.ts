import type { League } from "./statsTypes";

export type Stars = 1 | 2 | 3 | 4 | 5;
export type RatingLabel = "Elite" | "Strong" | "Solid" | "Lean" | "Pass";

export interface BookQuote { key: string; name: string; american: number; decimal: number; point: number | null; atLine: boolean; isBest: boolean; ev: number | null }
export interface PickLeg { sport: League; gameId: string; selectionId: string; book: string; bookName: string; american: number; label: string; event: string }

export interface BetPick {
  id: string;
  kind: "moneyline" | "spread" | "total" | "prop" | "parlay";
  label: string;
  market: string;
  game: { id: string; label: string; start: string };
  book: { key: string; name: string };
  american: number;
  decimal: number;
  line: number | null;
  projection: string;
  modelProbability: number;
  marketProbability: number | null;
  winProbability: number;
  edgePoints: number | null;
  ev: number;
  edge: number;
  confidence: number;
  risk: number;
  score: number;
  stars: Stars;
  rating: RatingLabel;
  reasons: Array<string>;
  comparison: Array<BookQuote>;
  legs: Array<PickLeg>;
}

export interface TeamSide {
  name: string; abbr: string | null; logo: string | null; record: string; last10: string; venueRecord: string;
  ratingPerGame: number; injuryAdjustment: number; injuredPlayers: Array<string>; backToBack: boolean; rank: number | null;
  metrics: Array<{ label: string; value: string }>;
}

export interface GameOfDay {
  game: { id: string; label: string; start: string };
  home: TeamSide;
  away: TeamSide;
  currentLine: string | null;
  total: number | null;
  modelLine: string;
  modelTotal: number;
  homeWinProbability: number;
  recommended: BetPick | null;
  reasons: Array<string>;
}

export interface LeagueGamesOfDay {
  league: League;
  label: string;
  status: "ok" | "no_games" | "no_picks" | "unavailable";
  message: string | null;
  slateDate: string | null;
  gamesEvaluated: number;
  gameOfDay: GameOfDay | null;
  bestBets: { overall: BetPick | null; underdog: BetPick | null; total: BetPick | null; prop: BetPick | null; sgp: BetPick | null };
  propNote: string | null;
  inputs: { used: Array<string>; unavailable: Array<string> };
  oddsSource: string | null;
  oddsUpdatedAt: string | null;
  updatedAt: string;
  nextRefreshAt: string;
}

export interface GamesOfDayResponse {
  leagues: Array<LeagueGamesOfDay>;
  refreshMinutes: number;
  updatedAt: string;
  sportsbooks: Array<{ key: string; name: string; kind: string; retired: string | null }>;
}
