import { settleWagerManually, SlipError } from "./simBetting.service";

describe("manual settlement of simulated wagers", () => {
  it("rejects self-reported wins and losses before touching the bankroll", async () => {
    for (const result of ["won", "lost"] as const) {
      const attempt = settleWagerManually(1, "1", result);
      await expect(attempt).rejects.toBeInstanceOf(SlipError);
      await expect(attempt).rejects.toMatchObject({ status: 403 });
    }
  });
});
