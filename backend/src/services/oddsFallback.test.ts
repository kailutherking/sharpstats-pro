jest.mock("../db/pool", () => ({ pool: { query: jest.fn().mockResolvedValue({ rows: [] }) } }));

import { ESPN_BLOCKED_NOTE, forceRefresh, getBoard, getDiagnostics, providerStatus } from "./odds.service";

const espnScoreboard = {
  events: [{
    id: "401999001",
    date: new Date(Date.now() + 86_400_000).toISOString(),
    competitions: [{
      status: { type: { state: "pre" } },
      competitors: [
        { homeAway: "home", team: { displayName: "Kansas City Chiefs", abbreviation: "KC" } },
        { homeAway: "away", team: { displayName: "New York Jets", abbreviation: "NYJ" } },
      ],
      odds: [{
        provider: { name: "DraftKings" },
        moneyline: { home: { close: { odds: "-520" } }, away: { close: { odds: "+390" } } },
        pointSpread: { home: { close: { line: "-9.5", odds: "-110" } }, away: { close: { line: "+9.5", odds: "-110" } } },
        total: { over: { close: { line: "o47.5", odds: "-110" } }, under: { close: { line: "u47.5", odds: "-110" } } },
      }],
    }],
  }],
};

describe("odds feed fallback", () => {
  const saved = { provider: process.env.ODDS_PROVIDER, key: process.env.ODDS_API_KEY };
  afterEach(() => {
    jest.restoreAllMocks();
    if (saved.provider === undefined) {delete process.env.ODDS_PROVIDER;} else {process.env.ODDS_PROVIDER = saved.provider;}
    if (saved.key === undefined) {delete process.env.ODDS_API_KEY;} else {process.env.ODDS_API_KEY = saved.key;}
  });

  it("serves ESPN DraftKings lines when The Odds API rejects the key, and reports it", async () => {
    process.env.ODDS_PROVIDER = "theoddsapi";
    process.env.ODDS_API_KEY = "bad-key";
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("the-odds-api")) {return new Response(JSON.stringify({ message: "Invalid API key" }), { status: 401 });}
      return new Response(JSON.stringify(espnScoreboard), { status: 200 });
    });

    await forceRefresh("nfl");
    const board = await getBoard("nfl", { category: "game" });
    expect(board.games.map((game) => game.id)).toEqual(["espn-401999001"]);
    expect(board.selections.filter((selection) => selection.best)).toHaveLength(6);
    expect(board.status.lastError).toBeNull();
    expect(board.status.warning).toMatch(/The Odds API failed .*ESPN/);

    const diagnostics = await getDiagnostics();
    expect(diagnostics.provider).toMatchObject({ apiKeyPresent: true, mode: "the-odds-api" });
    expect(diagnostics.cache.status).toBe("healthy");
    expect(diagnostics.sports.find((row) => row.sport === "nfl")).toMatchObject({ source: "espn", games: 1, gamesWithLines: 1, markets: 3, sportsbooks: 1 });
    expect(JSON.stringify(diagnostics)).not.toContain("bad-key");
  });

  it("explains an ESPN 403 as a blocked server instead of an empty slate", async () => {
    process.env.ODDS_PROVIDER = "theoddsapi";
    delete process.env.ODDS_API_KEY;
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.spyOn(global, "fetch").mockImplementation(async () => new Response("Forbidden", { status: 403 }));

    await forceRefresh("nba");
    const status = providerStatus("nba");
    expect(status.lastError).toMatch(/403/);
    expect(status.notes).toContain(ESPN_BLOCKED_NOTE);
  });

  it("keeps the configuration warning when no key is set", () => {
    process.env.ODDS_PROVIDER = "theoddsapi";
    delete process.env.ODDS_API_KEY;
    expect(providerStatus("mlb").warning).toMatch(/ODDS_API_KEY is empty/);
  });
});
