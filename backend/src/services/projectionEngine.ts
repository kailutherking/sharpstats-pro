import type { League } from "../providers/espnStats";

/**
 * Team-strength projections for Games of the Day. Pure functions, unit-tested.
 *
 * The model is deliberately simple and transparent: a team's rating is its scoring margin per game
 * (points, runs or goals), shrunk toward zero for small samples, adjusted for recent form, home/away
 * split, injuries (from the injury impact model) and back-to-backs, plus home advantage. Outcomes are
 * normal around the projected margin and total. Sportsbook markets are efficient, so callers blend
 * the model with the no-vig market price instead of betting the raw model (see `blendProbability`).
 */

export interface LeagueParams {
  /** Home advantage in points (runs, goals). */
  homeAdvantage: number;
  /** Games of evidence needed before a rating counts at half weight. */
  shrinkGames: number;
  /** Points per game added for last-10 win% above season win%. */
  formScale: number;
  /** Points per game added for venue win% above season win%. */
  venueScale: number;
  /** Penalty for playing on consecutive days. */
  restPenalty: number;
  /** Standard deviation of the final margin and of the total. */
  marginSigma: number;
  totalSigma: number;
  /** Weight of the model against the no-vig market (the rest is the market). */
  modelWeight: number;
  unit: string;
}

export const LEAGUE_PARAMS: Record<League, LeagueParams> = {
  nba: { homeAdvantage: 2.0, shrinkGames: 6, formScale: 5, venueScale: 2, restPenalty: 1.5, marginSigma: 12.5, totalSigma: 18, modelWeight: 0.25, unit: "pts" },
  nfl: { homeAdvantage: 1.6, shrinkGames: 3, formScale: 4, venueScale: 1.5, restPenalty: 0, marginSigma: 13.5, totalSigma: 13, modelWeight: 0.2, unit: "pts" },
  mlb: { homeAdvantage: 0.2, shrinkGames: 20, formScale: 0.5, venueScale: 0.3, restPenalty: 0, marginSigma: 4.3, totalSigma: 4.4, modelWeight: 0.15, unit: "runs" },
  nhl: { homeAdvantage: 0.2, shrinkGames: 10, formScale: 0.4, venueScale: 0.2, restPenalty: 0.15, marginSigma: 2.4, totalSigma: 2.2, modelWeight: 0.15, unit: "goals" },
  ncaab: { homeAdvantage: 3.2, shrinkGames: 5, formScale: 5, venueScale: 2, restPenalty: 1.0, marginSigma: 11, totalSigma: 16, modelWeight: 0.15, unit: "pts" },
};

/** Share of an injury's rating impact the model applies: by game day most injury news is in the line. */
export const INJURY_PRICED_IN = 0.6;

export interface TeamInput {
  name: string;
  pointsFor: number;
  pointsAgainst: number;
  gamesPlayed: number;
  seasonWinPct: number | null;
  last10: { wins: number; games: number } | null;
  /** Home win% for the home team, road win% for the away team. */
  venueWinPct: number | null;
  /** Status-weighted rating change from injuries (negative = weaker), per game, already discounted (see INJURY_PRICED_IN). */
  injuryAdjustment: number;
  backToBack: boolean;
}

export interface StrengthBreakdown { rating: number; form: number; venue: number; injuries: number; rest: number; total: number }

export interface GameProjection {
  /** Projected home margin (positive = home wins by that much). */
  margin: number;
  total: number;
  homeWinProbability: number;
  home: StrengthBreakdown;
  away: StrengthBreakdown;
  /** Smallest sample of the two teams, for confidence. */
  sampleGames: number;
}

const round = (value: number, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Standard normal CDF (Abramowitz–Stegun 7.1.26, error < 1.5e-7). */
export function normalCdf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return 0.5 * (1 + sign * erf);
}

export function parseRecord(record: string | null | undefined): { wins: number; games: number } | null {
  const match = /^(\d+)-(\d+)(?:-(\d+))?/.exec(record ?? "");
  if (!match) { return null; }
  const wins = Number(match[1]);
  const games = wins + Number(match[2]) + Number(match[3] ?? 0);
  return games > 0 ? { wins, games } : null;
}

export function teamStrength(team: TeamInput, params: LeagueParams): StrengthBreakdown {
  const games = Math.max(0, team.gamesPlayed);
  const rating = (team.pointsFor - team.pointsAgainst) * (games / (games + params.shrinkGames));
  const form = team.last10 && team.seasonWinPct !== null ? (team.last10.wins / team.last10.games - team.seasonWinPct) * params.formScale : 0;
  const venue = team.venueWinPct !== null && team.seasonWinPct !== null ? (team.venueWinPct - team.seasonWinPct) * params.venueScale : 0;
  const rest = team.backToBack ? -params.restPenalty : 0;
  const injuries = team.injuryAdjustment;
  return { rating: round(rating), form: round(form), venue: round(venue), injuries: round(injuries), rest, total: round(rating + form + venue + injuries + rest) };
}

export function projectGame(league: League, home: TeamInput, away: TeamInput): GameProjection {
  const params = LEAGUE_PARAMS[league];
  const homeStrength = teamStrength(home, params);
  const awayStrength = teamStrength(away, params);
  const margin = homeStrength.total - awayStrength.total + params.homeAdvantage;
  // Each side's expected score: its offense against the other defense; injuries trim the total a little.
  const total = (home.pointsFor + away.pointsAgainst) / 2 + (away.pointsFor + home.pointsAgainst) / 2 + (home.injuryAdjustment + away.injuryAdjustment) / 2;
  return {
    margin: round(margin),
    total: round(total),
    homeWinProbability: round(normalCdf(margin / params.marginSigma), 4),
    home: homeStrength,
    away: awayStrength,
    sampleGames: Math.min(home.gamesPlayed, away.gamesPlayed),
  };
}

export interface MarketCalibration { scale: number; totalOffset: number; games: number }

const median = (values: Array<number>) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/**
 * Fits the model to the slate's market before comparing: a scale for margins (least squares through
 * the origin, model margin → market margin) and a median offset for totals. Season scoring margins run
 * small next to sportsbook spreads, so without this every favorite looks overpriced. Needs 3+ games.
 */
export function calibrateToMarket(league: League, margins: Array<{ model: number; market: number }>, totals: Array<{ model: number; market: number }>): MarketCalibration {
  const params = LEAGUE_PARAMS[league];
  const usable = margins.filter((pair) => Number.isFinite(pair.model) && Number.isFinite(pair.market));
  const denominator = usable.reduce((sum, pair) => sum + pair.model * pair.model, 0);
  const scale = usable.length >= 3 && denominator > 0 ? clamp(usable.reduce((sum, pair) => sum + pair.model * pair.market, 0) / denominator, 0.7, 2.5) : 1;
  const diffs = totals.filter((pair) => Number.isFinite(pair.model) && Number.isFinite(pair.market)).map((pair) => pair.market - pair.model);
  const totalOffset = diffs.length >= 3 ? clamp(median(diffs), -params.totalSigma, params.totalSigma) : 0;
  return { scale: round(scale, 3), totalOffset: round(totalOffset, 2), games: usable.length };
}

/** Applies a slate calibration to a projection (margin, total and win probability). */
export function calibrated(league: League, projection: GameProjection, calibration: MarketCalibration): GameProjection {
  const margin = projection.margin * calibration.scale;
  return { ...projection, margin: round(margin), total: round(projection.total + calibration.totalOffset), homeWinProbability: round(normalCdf(margin / LEAGUE_PARAMS[league].marginSigma), 4) };
}

/** Probability a side covers `line` (its own spread, e.g. -4.5) given the projected margin for that side. */
export function coverProbability(sideMargin: number, line: number, sigma: number): number {
  return normalCdf((sideMargin + line) / sigma);
}

/** Probability the game goes over `line` given the projected total. */
export function overProbability(projectedTotal: number, line: number, sigma: number): number {
  return normalCdf((projectedTotal - line) / sigma);
}

const logit = (p: number) => Math.log(p / (1 - p));
const logistic = (x: number) => 1 / (1 + Math.exp(-x));

/** Largest model-vs-market gap (log-odds) the blend will act on; bigger gaps mostly mean missing information. */
export const MAX_LOGIT_GAP = 0.6;

/**
 * Blends the model with the no-vig market probability on the log-odds scale. The model can move the
 * market by at most `weight × MAX_LOGIT_GAP` (under 4 percentage points at a coin flip), and thin
 * samples lean harder on the market (full weight from 10 games of evidence).
 */
export function blendProbability(model: number, market: number | null, weight: number, sampleGames: number): number {
  const m = clamp(model, 0.01, 0.99);
  if (market === null) { return m; }
  const k = clamp(market, 0.01, 0.99);
  const w = weight * clamp(sampleGames / 10, 0.2, 1);
  return clamp(logistic(logit(k) + w * clamp(logit(m) - logit(k), -MAX_LOGIT_GAP, MAX_LOGIT_GAP)), 0.01, 0.99);
}

/** Model-vs-market disagreement in log-odds (0 = agree). */
export function disagreement(model: number, market: number | null): number {
  if (market === null) { return 0; }
  return Math.abs(logit(clamp(model, 0.01, 0.99)) - logit(clamp(market, 0.01, 0.99)));
}

export interface PropProjection { projection: number; sigma: number; overProbability: number }

/**
 * Player prop projection from real game logs: last-5 average, last-10 average and season average
 * (whichever exist), with spread from the recent games.
 */
export function projectProp(input: { recent: Array<number>; averageL10: number | null; averageSeason: number | null; line: number }): PropProjection | null {
  const last5 = input.recent.slice(0, 5);
  const parts: Array<[number | null, number]> = [
    [last5.length >= 3 ? last5.reduce((a, b) => a + b, 0) / last5.length : null, 0.3],
    [input.averageL10, 0.4],
    [input.averageSeason, 0.3],
  ];
  const usable = parts.filter((part): part is [number, number] => part[0] !== null && Number.isFinite(part[0]));
  if (!usable.length) { return null; }
  const weight = usable.reduce((sum, [, w]) => sum + w, 0);
  const projection = usable.reduce((sum, [value, w]) => sum + value * w, 0) / weight;
  const sample = input.recent.slice(0, 10);
  const mean = sample.length ? sample.reduce((a, b) => a + b, 0) / sample.length : projection;
  const sd = sample.length >= 3 ? Math.sqrt(sample.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (sample.length - 1)) : 0;
  const sigma = Math.max(sd, projection * 0.2, 0.5);
  return { projection: round(projection, 1), sigma: round(sigma, 2), overProbability: round(overProbability(projection, input.line, sigma), 4) };
}
