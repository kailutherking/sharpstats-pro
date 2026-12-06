import { isResearchKind, nextReset, OBJECTIVES, objectiveProgress, payoutFor, REWARD_RULES, rewardDay, STREAK_BONUSES, streakFrom } from "./rewards.service";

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

  it("completes objectives on distinct items", () => {
    const games = OBJECTIVES.find((objective) => objective.key === "live_games_3")!;
    expect(objectiveProgress(games, 2)).toEqual({ progress: 2, completed: false });
    expect(objectiveProgress(games, 4)).toEqual({ progress: 3, completed: true });
  });

  it("covers the research workflow with six objectives", () => {
    expect(OBJECTIVES.map((objective) => objective.kind)).toEqual(["injury_view", "line_movement", "book_compare", "team_research", "live_game", "prop_research"]);
    for (const kind of ["line_movement", "book_compare", "team_research"] as const) { expect(payoutFor(REWARD_RULES[kind], 0, 0)).toBe(25); }
  });

  it("counts research, not check-ins or bonuses, toward the streak", () => {
    expect(isResearchKind("injury_view")).toBe(true);
    expect(isResearchKind("daily_login")).toBe(false);
    expect(isResearchKind("mission")).toBe(false);
    expect(isResearchKind("streak")).toBe(false);
    expect(STREAK_BONUSES[7]).toBe(100);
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

describe("research streak", () => {
  it("counts consecutive research days ending today or yesterday", () => {
    expect(streakFrom([], "2026-11-29")).toBe(0);
    expect(streakFrom(["2026-11-29", "2026-11-28", "2026-11-27"], "2026-11-29")).toBe(3);
    // Not researched yet today: yesterday's streak is still alive.
    expect(streakFrom(["2026-11-28", "2026-11-27"], "2026-11-29")).toBe(2);
    // A missed day breaks it.
    expect(streakFrom(["2026-11-29", "2026-11-27", "2026-11-26"], "2026-11-29")).toBe(1);
    expect(streakFrom(["2026-11-26"], "2026-11-29")).toBe(0);
  });

  it("crosses the daylight-saving change", () => {
    expect(streakFrom(["2026-11-02", "2026-11-01", "2026-10-31"], "2026-11-02")).toBe(3);
  });
});

