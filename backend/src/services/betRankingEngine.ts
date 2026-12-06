import { disagreement } from "./projectionEngine";

/**
 * Best Bet engine: scores a priced candidate bet from its blended win probability and price.
 * Pure functions, unit-tested.
 *
 * - Expected value: p × decimal − 1 at the best available price.
 * - Edge: blended probability minus the price's implied probability.
 * - Confidence (0–100): how much the evidence agrees, not a win probability. Model and market on the
 *   same side, a moderate projected edge, number of books in the consensus, sample size, line movement
 *   with or against the bet, injury data available. A model far from the market loses confidence:
 *   sportsbooks price in news (lineups, rest decisions) the model can't see.
 * - Risk (0–100): price length, prop and parlay variance, thin markets.
 * - Score: capped EV plus edge, tilted by confidence and risk. Stars map the score to Elite / Strong /
 *   Solid / Lean / Pass; Elite needs confidence 65+, Strong 55+.
 */

export type CandidateKind = "moneyline" | "spread" | "total" | "prop" | "parlay";

export interface BetCandidate {
  kind: CandidateKind;
  /** Blended win probability. */
  probability: number;
  modelProbability: number;
  marketProbability: number | null;
  decimal: number;
  /** Books contributing to the no-vig consensus. */
  books: number;
  sampleGames: number;
  /** Projected edge in points (runs, goals, stat units) where it applies. */
  edgePoints: number | null;
  /** Scale for edgePoints: the outcome's standard deviation. */
  edgeScale: number | null;
  /** Steam or sharp-book movement toward this side. */
  movementToward: boolean;
  /** Reverse line movement or market moving away from this side. */
  movementAgainst: boolean;
  injuryData: boolean;
}

export interface BetRating {
  ev: number;
  edge: number;
  winProbability: number;
  confidence: number;
  risk: number;
  score: number;
  stars: 1 | 2 | 3 | 4 | 5;
  rating: "Elite" | "Strong" | "Solid" | "Lean" | "Pass";
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const round = (value: number, digits = 4) => Math.round(value * 10 ** digits) / 10 ** digits;

const PASS_TIER = { min: -Infinity, stars: 1, rating: "Pass" } as const;

export const STAR_SCALE: Array<{ min: number; stars: BetRating["stars"]; rating: BetRating["rating"] }> = [
  { min: 6, stars: 5, rating: "Elite" },
  { min: 4, stars: 4, rating: "Strong" },
  { min: 2.5, stars: 3, rating: "Solid" },
  { min: 1, stars: 2, rating: "Lean" },
  PASS_TIER,
];
/** EV above this adds nothing to the score: long prices shouldn't buy a rating. */
export const EV_SCORE_CAP = 0.06;

export function confidenceScore(candidate: BetCandidate): number {
  let score = 50;
  const gap = disagreement(candidate.modelProbability, candidate.marketProbability);
  // Model leaning the same way as the bet helps only while it stays near the market.
  if (candidate.marketProbability !== null) { score += candidate.modelProbability <= candidate.marketProbability ? -6 : gap <= 0.6 ? 8 : 2; }
  // A moderate projected edge supports the bet; past ~0.3 standard deviations the bonus fades away.
  if (candidate.edgePoints !== null && candidate.edgeScale) {
    const x = clamp(candidate.edgePoints / candidate.edgeScale, -1, 1.5);
    score += x <= 0.3 ? x * 30 : 9 - (x - 0.3) * 30;
  }
  if (gap > 0.6) { score -= (gap - 0.6) * 25; }
  score += candidate.books >= 6 ? 8 : candidate.books >= 4 ? 5 : candidate.books >= 2 ? 1 : -8;
  score += candidate.sampleGames >= 15 ? 8 : candidate.sampleGames >= 8 ? 4 : candidate.sampleGames >= 3 ? 0 : -10;
  if (candidate.movementToward) { score += 7; }
  if (candidate.movementAgainst) { score -= 9; }
  if (candidate.injuryData) { score += 3; }
  if (candidate.decimal >= 3.5) { score -= 8; }
  if (candidate.kind === "parlay") { score -= 10; }
  return Math.round(clamp(score, 5, 95));
}

export function riskScore(candidate: BetCandidate, confidence: number): number {
  let risk = 25 + clamp((candidate.decimal - 1.9) * 18, -10, 45);
  if (candidate.kind === "prop") { risk += 12; }
  if (candidate.kind === "parlay") { risk += 25; }
  if (candidate.books < 3) { risk += 8; }
  risk += (60 - confidence) * 0.3;
  return Math.round(clamp(risk, 5, 95));
}

export function rateBet(candidate: BetCandidate): BetRating {
  const implied = 1 / candidate.decimal;
  const ev = candidate.probability * candidate.decimal - 1;
  const edge = candidate.probability - implied;
  const confidence = confidenceScore(candidate);
  const risk = riskScore(candidate, confidence);
  // Capped EV and edge (in percentage points) dominate; confidence and risk tilt close calls.
  const score = Math.min(ev, EV_SCORE_CAP) * 100 * 0.5 + edge * 100 * 0.5 + (confidence - 50) * 0.06 - (risk - 50) * 0.03;
  let tier = STAR_SCALE.find((item) => score >= item.min)!;
  if (tier.stars === 5 && confidence < 65) { tier = STAR_SCALE[1]!; }
  if (tier.stars === 4 && confidence < 55) { tier = STAR_SCALE[2]!; }
  // Large model-vs-market gaps usually mean news the model can't see: cap the rating.
  const gap = disagreement(candidate.modelProbability, candidate.marketProbability);
  if (gap > 0.8 && tier.stars > 3) { tier = STAR_SCALE[2]!; }
  else if (gap > 0.6 && tier.stars > 4) { tier = STAR_SCALE[1]!; }
  // Never call a negative-EV bet anything better than a pass.
  const final = ev <= 0 ? PASS_TIER : tier;
  return { ev: round(ev), edge: round(edge), winProbability: round(candidate.probability), confidence, risk, score: round(score, 2), stars: final.stars, rating: final.rating };
}

/** A bet qualifies as a "best bet" at Lean or better (positive EV by construction). */
export const qualifies = (rating: BetRating) => rating.stars >= 2;
