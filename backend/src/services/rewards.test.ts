import { MISSIONS, REWARD_RULES, missionProgress, nextReset, payoutFor, rewardDay } from "./rewards.service";

describe("reward rules", () => {
  it("pays live games $100 up to five a day ($500)", () => {
    const rule = REWARD_RULES.live_game;
    expect(rule.amount * rule.maxPerDay).toBe(500);
    expect([0, 1, 2, 3, 4, 5, 6].map((paid) => payoutFor(rule, paid, 0))).toEqual([100, 100, 100, 100, 100, 0, 0]);
  });

  it("pays each research page $25 once a day", () => {
    for (const kind of ["stats_view", "injury_view", "odds_view", "player_research", "prop_research"] as const) {
      expect(payoutFor(REWARD_RULES[kind], 0, 0)).toBe(25);
      expect(payoutFor(REWARD_RULES[kind], 1, 0)).toBe(0);
    }
  });

  it("pays a follow once per team or player, ever", () => {
    expect(payoutFor(REWARD_RULES.follow, 0, 0)).toBe(10);
    expect(payoutFor(REWARD_RULES.follow, 0, 1)).toBe(0);
    expect(payoutFor(REWARD_RULES.follow, 5, 0)).toBe(0);
  });

  it("completes missions on distinct items", () => {
    const games = MISSIONS.find((mission) => mission.key === "live_games_3")!;
    expect(missionProgress(games, 2)).toEqual({ progress: 2, completed: false });
    expect(missionProgress(games, 4)).toEqual({ progress: 3, completed: true });
  });
});

describe("reward day", () => {
  it("uses US Eastern dates, including around midnight UTC", () => {
    expect(rewardDay(new Date("2026-11-15T03:30:00Z"))).toBe("2026-11-14");
    expect(rewardDay(new Date("2026-11-15T05:30:00Z"))).toBe("2026-11-15");
  });

  it("resets at the next Eastern midnight in standard and daylight time", () => {
    expect(nextReset(new Date("2026-11-14T15:00:00Z"))).toBe("2026-11-15T05:00:00.000Z");
    expect(nextReset(new Date("2026-07-04T15:00:00Z"))).toBe("2026-07-05T04:00:00.000Z");
  });
});
