const query = jest.fn<Promise<{ rows: Array<unknown> }>, [string, Array<unknown>?]>();
jest.mock("../db/pool", () => ({ pool: { query: async (sql: string, params?: Array<unknown>) => query(sql, params) } }));

import { oddsSnapshot, restoreBoards } from "./odds.service";

describe("odds board restore after a restart", () => {
  const saved = { provider: process.env.ODDS_PROVIDER, key: process.env.ODDS_API_KEY };
  afterEach(() => {
    jest.restoreAllMocks();
    if (saved.provider === undefined) { delete process.env.ODDS_PROVIDER; } else { process.env.ODDS_PROVIDER = saved.provider; }
    if (saved.key === undefined) { delete process.env.ODDS_API_KEY; } else { process.env.ODDS_API_KEY = saved.key; }
  });

  it("serves the last refresh's lines and waits for the next paced refresh", async () => {
    process.env.ODDS_PROVIDER = "theoddsapi";
    process.env.ODDS_API_KEY = "test-key";
    // Refreshed moments ago, so no paced refresh is due yet.
    const seenAt = new Date(Date.now() - 5000);
    const game = { game_id: "nhl-game-1", home_team: "Pittsburgh Penguins", away_team: "San Jose Sharks", home_abbr: null, away_abbr: null, commence_time: new Date(Date.now() + 3_600_000), status: "pregame" };
    const line = (book: string, selection: string, price: number) => ({ sport: "nhl", ...game, market_key: "h2h", book_key: book, selection, participant: "", point: null, price_american: price, last_seen_at: seenAt });
    query.mockImplementation(async (sql: string) => ({
      rows: sql.includes("WITH latest AS") ? [line("draftkings", "Pittsburgh Penguins", -150), line("draftkings", "San Jose Sharks", 130), line("fanduel", "Pittsburgh Penguins", -140), line("fanduel", "San Jose Sharks", 120)] : [],
    }));
    const providerCall = jest.spyOn(global, "fetch").mockImplementation(async () => { throw new Error("no provider call expected"); });

    await restoreBoards();
    const snapshot = await oddsSnapshot("nhl");
    expect(snapshot.source).toBe("the-odds-api");
    expect(snapshot.fetchedAt).toBe(seenAt.toISOString());
    expect(snapshot.games.map((row) => [row.id, row.homeTeam, row.status])).toEqual([["nhl-game-1", "Pittsburgh Penguins", "pregame"]]);
    expect(snapshot.selections.length).toBeGreaterThan(0);
    expect(providerCall).not.toHaveBeenCalled();
  });
});
