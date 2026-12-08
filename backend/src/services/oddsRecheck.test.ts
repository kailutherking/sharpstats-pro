const query = jest.fn<Promise<{ rows: Array<unknown> }>, [string, Array<unknown>?]>();
jest.mock("../db/pool", () => ({ pool: { query: async (sql: string, params?: Array<unknown>) => query(sql, params) } }));

import { oddsSnapshot, restoreBoards } from "./odds.service";

async function sharks() {
  return (await oddsSnapshot("nhl")).selections.find((selection) => selection.selection === "San Jose Sharks");
}

/**
 * Production 3.4.1 kept badges from the moment of a refresh until the next one (hours under credit
 * pacing). The board must re-run validation against the clock even when no new data has arrived.
 */
describe("signal recheck without new data", () => {
  const saved = { provider: process.env.ODDS_PROVIDER, key: process.env.ODDS_API_KEY };
  afterEach(() => {
    jest.restoreAllMocks();
    if (saved.provider === undefined) { delete process.env.ODDS_PROVIDER; } else { process.env.ODDS_PROVIDER = saved.provider; }
    if (saved.key === undefined) { delete process.env.ODDS_API_KEY; } else { process.env.ODDS_API_KEY = saved.key; }
  });

  it("drops a Positive EV badge once its price goes stale, without a refresh", async () => {
    process.env.ODDS_PROVIDER = "theoddsapi";
    process.env.ODDS_API_KEY = "test-key";
    const start = Date.now();
    const seenAt = new Date(start - 5000);
    const game = { game_id: "nhl-recheck-1", home_team: "Pittsburgh Penguins", away_team: "San Jose Sharks", home_abbr: null, away_abbr: null, commence_time: new Date(start + 6 * 3_600_000), status: "pregame" };
    const line = (book: string, selection: string, price: number) => ({ sport: "nhl", ...game, market_key: "h2h", book_key: book, selection, participant: "", point: null, price_american: price, last_seen_at: seenAt });
    query.mockImplementation(async (sql: string) => ({
      rows: sql.includes("WITH latest AS") ? [
        line("draftkings", "Pittsburgh Penguins", -150), line("draftkings", "San Jose Sharks", 130),
        line("fanduel", "Pittsburgh Penguins", -145), line("fanduel", "San Jose Sharks", 125),
        line("betmgm", "Pittsburgh Penguins", -155), line("betmgm", "San Jose Sharks", 150),
      ] : [],
    }));
    jest.spyOn(global, "fetch").mockImplementation(async () => { throw new Error("no provider call expected"); });
    await restoreBoards();

    const fresh = await sharks();
    expect(fresh?.tier).not.toBeNull();
    expect(fresh?.validation.ev?.valid).toBe(true);

    // 20 minutes later, nothing refreshed: the same cached board must now fail freshness.
    jest.spyOn(Date, "now").mockReturnValue(start + 20 * 60_000);
    const later = await sharks();
    expect(later?.ev).not.toBeNull();
    expect(later?.tier).toBeNull();
    expect(later?.validation.ev?.rejectedBy).toContain("freshness");
  });
});
