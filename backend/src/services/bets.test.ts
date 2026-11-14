import { calculateProfitLoss, parseBetPatch } from "./bets";

describe("calculateProfitLoss", () => {
  it("calculates decimal-odds winnings to cents", () => {
    expect(calculateProfitLoss("win", 1.91, 25)).toBe(22.75);
  });

  it("records losses and leaves pushes and pending bets at zero", () => {
    expect(calculateProfitLoss("loss", 1.91, 25)).toBe(-25);
    expect(calculateProfitLoss("push", 1.91, 25)).toBe(0);
    expect(calculateProfitLoss("pending", 1.91, 25)).toBe(0);
  });
});

describe("parseBetPatch", () => {
  it("keeps only the fields sent so settling a bet does not reset its other fields", () => {
    expect(parseBetPatch({ result: "win" })).toEqual({ result: "win" });
  });

  it("still validates and coerces the fields that are sent", () => {
    expect(parseBetPatch({ odds: "2.5", notes: "updated", closing_odds: "" })).toEqual({ odds: 2.5, notes: "updated", closing_odds: null });
    expect(() => parseBetPatch({ odds: 0.5 })).toThrow();
    expect(() => parseBetPatch({ result: "won" })).toThrow();
  });
});
