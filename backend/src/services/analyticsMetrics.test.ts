import { bestGroup, currentStreak, longestWinStreak } from "./analyticsMetrics";

describe("analytics metrics", () => {
  it("measures the longest win streak, ignoring pushes", () => {
    expect(longestWinStreak([])).toBe(0);
    expect(longestWinStreak(["win", "win", "loss", "win", "push", "win", "win", "loss"])).toBe(3);
  });

  it("reports the current streak from the latest decision", () => {
    expect(currentStreak([])).toBeNull();
    expect(currentStreak(["push"])).toBeNull();
    expect(currentStreak(["win", "loss", "loss", "push"])).toEqual({ type: "loss", length: 2 });
    expect(currentStreak(["loss", "win", "win"])).toEqual({ type: "win", length: 2 });
  });

  it("picks the most profitable group and handles empty history", () => {
    expect(bestGroup([])).toBeNull();
    expect(bestGroup([
      { name: "NFL", decisions: "2", wins: "0", profit_loss: "-40" },
      { name: "NBA", decisions: "4", wins: "3", profit_loss: "55.5" },
    ])).toEqual({ name: "NBA", profit_loss: 55.5, decisions: 4, win_rate: 75 });
  });
});
