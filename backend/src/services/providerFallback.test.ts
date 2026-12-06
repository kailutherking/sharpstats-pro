const query = jest.fn<Promise<{ rows: Array<unknown> }>, [string, Array<unknown>?]>();
jest.mock("../db/pool", () => ({ pool: { query: async (sql: string, params?: Array<unknown>) => query(sql, params) } }));
const oddsSnapshot = jest.fn<Promise<unknown>, [string]>();
jest.mock("./odds.service", () => ({ oddsSnapshot: async (sport: string) => oddsSnapshot(sport) }));

import { getInjuryReport } from "./injury.service";
import { listLiveGames, ODDS_SCHEDULE_SOURCE, scheduleFromOdds } from "./liveGame.service";
import { clearStatsCache } from "./statsCache";
import type { OddsGame } from "./oddsTypes";

const NOW = Date.parse("2026-12-06T15:00:00Z");
const oddsGame = (id: string, commenceTime: string, status: OddsGame["status"]): OddsGame => ({
  id, sport: "nba", homeTeam: "Houston Rockets", awayTeam: "Phoenix Suns", homeAbbr: "HOU", awayAbbr: "PHX", homeLogo: null, awayLogo: null, commenceTime, status, provider: "the-odds-api",
});

const savedInjury = {
  athlete_id: "4594268", player_name: "Anthony Edwards", team_id: "16", team_name: "Minnesota Timberwolves", team_abbr: "MIN", position: "G", status: "Out",
  provider_status: "Out", injury_type: "Hamstring", body_location: "Leg", injury_detail: "Strain", side: "Left", return_date: new Date("2026-12-10T00:00:00Z"),
  short_comment: "Out Sunday.", long_comment: "Hamstring strain.", reported_at: new Date("2026-12-06T12:00:00Z"), first_reported_at: new Date("2026-12-04T12:00:00Z"),
  source: "ESPN", headshot: null, updated_at: new Date("2026-12-06T14:17:00Z"),
};

describe("provider fallbacks when ESPN refuses the server (403)", () => {
  beforeEach(() => {
    clearStatsCache();
    query.mockReset().mockResolvedValue({ rows: [] });
    oddsSnapshot.mockReset();
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    jest.spyOn(global, "fetch").mockImplementation(async () => new Response("Forbidden", { status: 403 }));
  });
  afterEach(() => jest.restoreAllMocks());

  it("serves the saved injury report, marked stale, instead of failing", async () => {
    query.mockImplementation(async (sql: string) => ({ rows: sql.includes("FROM injuries WHERE league=$1 AND active") && sql.includes("long_comment") ? [savedInjury] : [] }));
    const report = await getInjuryReport("nba", {});
    expect(report.stale).toBe(true);
    expect(report.fetchedAt).toBe("2026-12-06T14:17:00.000Z");
    expect(report.injuries).toHaveLength(1);
    expect(report.injuries[0]).toMatchObject({ name: "Anthony Edwards", status: "Out", returnDate: "2026-12-10", firstReportedAt: "2026-12-04T12:00:00.000Z" });
    expect(report.teams[0]).toMatchObject({ teamAbbr: "MIN", out: 1 });
  });

  it("still fails when nothing was ever saved", async () => {
    await expect(getInjuryReport("nba", {})).rejects.toThrow(/403/);
  });

  it("lists the odds feed's schedule when the scoreboard fails", async () => {
    const games = [oddsGame("abc", new Date(Date.now() + 3_600_000).toISOString(), "pregame")];
    oddsSnapshot.mockResolvedValue({ games, selections: [], fetchedAt: new Date().toISOString(), source: "the-odds-api" });
    const list = await listLiveGames("nba");
    expect(list.source).toBe(ODDS_SCHEDULE_SOURCE);
    expect(list.notice).toMatch(/scores are unavailable/i);
    expect(list.games.map((game) => [game.id, game.status, game.home.name, game.away.name])).toEqual([["abc", "pregame", "Houston Rockets", "Phoenix Suns"]]);
    // Odds-feed ids must not be written to the ESPN games table.
    expect(query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO games"))).toBe(false);
  });

  it("shows real NHL scores from the league feed before falling back to the odds schedule", async () => {
    oddsSnapshot.mockResolvedValue({ games: [], selections: [], fetchedAt: null, source: null });
    jest.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/v1/score/")) {
        return Response.json({ games: [{ id: "2026020500", gameState: "LIVE", startTimeUTC: new Date().toISOString(), periodDescriptor: { number: 2, periodType: "REG" }, clock: { timeRemaining: "08:12" },
          homeTeam: { id: 5, name: { default: "Penguins" }, placeName: { default: "Pittsburgh" }, abbrev: "PIT", score: 2 }, awayTeam: { id: 28, name: { default: "Sharks" }, placeName: { default: "San Jose" }, abbrev: "SJS", score: 1 } }] });
      }
      if (url.includes("/v1/schedule/")) { return Response.json({ gameWeek: [] }); }
      return new Response("Forbidden", { status: 403 });
    });
    const list = await listLiveGames("nhl");
    expect(list.source).toMatch(/NHL official API/);
    expect(list.notice).toMatch(/official NHL feed/);
    expect(list.games[0]).toMatchObject({ status: "live", statusDetail: "08:12 - P2", home: { name: "Pittsburgh Penguins", score: 2 }, away: { score: 1 } });
    expect(query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO games"))).toBe(false);
  });

  it("serves MLB's own injured list when ESPN fails, without touching the injuries table", async () => {
    jest.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("statsapi.mlb.com/api/v1/teams?")) { return Response.json({ teams: [{ id: 113, name: "Cincinnati Reds", abbreviation: "CIN", teamName: "Reds" }] }); }
      if (url.includes("/roster")) { return Response.json({ roster: [
        { person: { id: "668881", fullName: "Hunter Greene" }, position: { abbreviation: "P", name: "Pitcher" }, status: { code: "D15", description: "Injured 15-Day" } },
        { person: { id: 1, fullName: "Healthy Player" }, position: { abbreviation: "C" }, status: { code: "A", description: "Active" } },
      ] }); }
      if (url.includes("/transactions")) { return Response.json({ transactions: [{ person: { id: "668881" }, effectiveDate: "2026-08-01", description: "Cincinnati Reds placed RHP Hunter Greene on the 15-day injured list. Right elbow inflammation." }] }); }
      return new Response("Forbidden", { status: 403 });
    });
    const report = await getInjuryReport("mlb", {});
    expect(report.source).toMatch(/MLB Stats API/);
    expect(report.stale).toBe(false);
    expect(report.injuries).toHaveLength(1);
    expect(report.injuries[0]).toMatchObject({ name: "Hunter Greene", teamAbbr: "CIN", status: "Injured Reserve", injuryType: "Right elbow inflammation", side: "Right" });
    expect(query.mock.calls.some(([sql]) => /INSERT INTO injuries|UPDATE injuries/.test(String(sql)))).toBe(false);
  });

  it("keeps the provider error when the odds feed has no games either", async () => {
    oddsSnapshot.mockResolvedValue({ games: [], selections: [], fetchedAt: null, source: null });
    await expect(listLiveGames("nba")).rejects.toThrow(/403/);
  });

  it("builds score-free games within 36 hours of now", () => {
    const games = scheduleFromOdds("nba", [
      oddsGame("live", "2026-12-06T14:00:00Z", "live"),
      oddsGame("soon", "2026-12-06T23:30:00Z", "pregame"),
      oddsGame("far", "2026-12-09T00:00:00Z", "pregame"),
    ], NOW);
    expect(games.map((game) => game.id)).toEqual(["live", "soon"]);
    expect(games[0]).toMatchObject({ status: "live", statusDetail: "In progress · score unavailable", shortName: "PHX @ HOU" });
    expect(games[0].home.score).toBeNull();
    expect(games[1].statusDetail).toBe("12/6, 6:30 PM EST");
  });
});
