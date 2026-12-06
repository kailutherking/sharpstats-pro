import { blendProbability, calibrated, calibrateToMarket, coverProbability, disagreement, LEAGUE_PARAMS, normalCdf, overProbability, parseRecord, projectGame, projectProp, teamStrength } from "./projectionEngine";
import type { TeamInput } from "./projectionEngine";

const team = (over: Partial<TeamInput> = {}): TeamInput => ({
  name: "Team", pointsFor: 115, pointsAgainst: 110, gamesPlayed: 20, seasonWinPct: 0.6, last10: { wins: 6, games: 10 }, venueWinPct: 0.6, injuryAdjustment: 0, backToBack: false, ...over,
});

describe("projection engine", () => {
  it("computes the standard normal CDF", () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
    expect(normalCdf(-1)).toBeCloseTo(0.1587, 3);
  });

  it("parses records with ties and overtime losses", () => {
    expect(parseRecord("8-2")).toEqual({ wins: 8, games: 10 });
    expect(parseRecord("8-1-1")).toEqual({ wins: 8, games: 10 });
    expect(parseRecord("")).toBeNull();
    expect(parseRecord("0-0")).toBeNull();
  });

  it("shrinks small samples and applies form, venue, injuries and rest", () => {
    const params = LEAGUE_PARAMS.nba;
    expect(teamStrength(team({ gamesPlayed: 6 }), params).rating).toBeCloseTo(2.5, 2);
    expect(teamStrength(team({ gamesPlayed: 60 }), params).rating).toBeCloseTo(4.55, 2);
    const hot = teamStrength(team({ last10: { wins: 9, games: 10 } }), params);
    expect(hot.form).toBeCloseTo(1.5, 2);
    expect(teamStrength(team({ backToBack: true, injuryAdjustment: -2 }), params).total).toBeCloseTo(teamStrength(team(), params).total - 3.5, 2);
  });

  it("projects equal teams as a home-advantage game", () => {
    const projection = projectGame("nba", team(), team());
    expect(projection.margin).toBeCloseTo(LEAGUE_PARAMS.nba.homeAdvantage, 2);
    expect(projection.total).toBeCloseTo(225, 1);
    expect(projection.homeWinProbability).toBeGreaterThan(0.5);
    const swapped = projectGame("nba", team({ pointsFor: 105 }), team({ pointsFor: 120 }));
    expect(swapped.margin).toBeLessThan(0);
  });

  it("prices spreads and totals off the projection", () => {
    expect(coverProbability(4.5, -4.5, 12.5)).toBeCloseTo(0.5, 6);
    expect(coverProbability(7, -4.5, 12.5)).toBeGreaterThan(0.5);
    expect(overProbability(230, 225.5, 18)).toBeGreaterThan(0.5);
    expect(overProbability(220, 225.5, 18)).toBeLessThan(0.5);
  });

  it("only lets the model move the market a little, less on thin samples", () => {
    expect(blendProbability(0.9, 0.5, 0.25, 20)).toBeLessThan(0.54);
    expect(blendProbability(0.9, 0.5, 0.25, 20)).toBeGreaterThan(0.5);
    expect(blendProbability(0.9, 0.5, 0.25, 2)).toBeLessThan(blendProbability(0.9, 0.5, 0.25, 20));
    expect(blendProbability(0.3, 0.5, 0.25, 20)).toBeLessThan(0.5);
    expect(blendProbability(0.7, null, 0.25, 20)).toBe(0.7);
    expect(disagreement(0.5, 0.5)).toBe(0);
    expect(disagreement(0.65, 0.39)).toBeGreaterThan(1);
  });

  it("projects props from game logs", () => {
    const prop = projectProp({ recent: [30, 32, 28, 35, 31, 26, 29, 33, 27, 30], averageL10: 30.1, averageSeason: 28.5, line: 27.5 })!;
    expect(prop.projection).toBeGreaterThan(28.5);
    expect(prop.overProbability).toBeGreaterThan(0.6);
    expect(projectProp({ recent: [], averageL10: null, averageSeason: null, line: 10 })).toBeNull();
  });

  it("calibrates the model's margins and totals to the slate's market", () => {
    // The market's margins run twice the model's; totals sit 4 points higher.
    const fit = calibrateToMarket("nba", [{ model: 2, market: 4 }, { model: -3, market: -6 }, { model: 5, market: 10 }], [{ model: 220, market: 224 }, { model: 215, market: 219 }, { model: 230, market: 234 }]);
    expect(fit.scale).toBeCloseTo(2, 3);
    expect(fit.totalOffset).toBeCloseTo(4, 2);
    const projection = calibrated("nba", projectGame("nba", team(), team()), fit);
    expect(projection.margin).toBeCloseTo(LEAGUE_PARAMS.nba.homeAdvantage * 2, 2);
    expect(projection.total).toBeCloseTo(229, 1);
    // Too few games: no adjustment; extreme fits are clamped.
    expect(calibrateToMarket("nba", [{ model: 2, market: 4 }], [])).toEqual({ scale: 1, totalOffset: 0, games: 1 });
    expect(calibrateToMarket("nba", [{ model: 1, market: 10 }, { model: 1, market: 10 }, { model: 1, market: 10 }], []).scale).toBe(2.5);
  });
});
