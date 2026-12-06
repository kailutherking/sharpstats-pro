import { confidenceScore, qualifies, rateBet } from './betRankingEngine';
import type { BetCandidate } from './betRankingEngine';

const candidate = (over: Partial<BetCandidate> = {}): BetCandidate => ({
  kind: "spread", probability: 0.545, modelProbability: 0.6, marketProbability: 0.52, decimal: 1.909, books: 6, sampleGames: 20,
  edgePoints: 2, edgeScale: 12.5, movementToward: false, movementAgainst: false, injuryData: true, ...over,
});

describe("best bet engine", () => {
  it("computes EV and edge at the best price", () => {
    const rating = rateBet(candidate());
    expect(rating.ev).toBeCloseTo(0.545 * 1.909 - 1, 4);
    expect(rating.edge).toBeCloseTo(0.545 - 1 / 1.909, 4);
    expect(qualifies(rating)).toBe(true);
  });

  it("never rates a negative-EV bet above a pass", () => {
    const rating = rateBet(candidate({ probability: 0.5 }));
    expect(rating.ev).toBeLessThan(0);
    expect(rating.stars).toBe(1);
    expect(rating.rating).toBe("Pass");
    expect(qualifies(rating)).toBe(false);
  });

  it("loses confidence when the model is far from the market or the market moves away", () => {
    const base = confidenceScore(candidate());
    expect(confidenceScore(candidate({ modelProbability: 0.85 }))).toBeLessThan(base);
    expect(confidenceScore(candidate({ movementAgainst: true }))).toBeLessThan(base);
    expect(confidenceScore(candidate({ movementToward: true }))).toBeGreaterThan(base);
    expect(confidenceScore(candidate({ edgePoints: 12 }))).toBeLessThan(base);
    expect(confidenceScore(candidate({ books: 1, sampleGames: 1 }))).toBeLessThan(base);
  });

  it("does not let a long price buy an elite rating", () => {
    const longshot = rateBet(candidate({ kind: "moneyline", probability: 0.3, modelProbability: 0.55, marketProbability: 0.2, decimal: 5.25, edgePoints: null }));
    expect(longshot.ev).toBeGreaterThan(0.5);
    expect(longshot.stars).toBeLessThan(5);
    expect(longshot.risk).toBeGreaterThan(rateBet(candidate()).risk);
  });

  it("rates a strong, agreeing, well-supported edge highly", () => {
    const rating = rateBet(candidate({ probability: 0.57, movementToward: true }));
    expect(rating.stars).toBeGreaterThanOrEqual(4);
  });

  it("caps the rating when the model is far from the market", () => {
    const far = rateBet(candidate({ kind: "moneyline", probability: 0.43, modelProbability: 0.63, marketProbability: 0.39, decimal: 2.52, edgePoints: null, movementToward: true }));
    expect(far.ev).toBeGreaterThan(0.05);
    expect(far.stars).toBeLessThanOrEqual(3);
  });
});
