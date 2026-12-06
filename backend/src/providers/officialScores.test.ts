import { isInjuredListCode, parseIlTransaction } from "./mlbInjuries";
import { liveScoreboard, normalizeMlbGame, normalizeNhlGame, scoreboardForDate } from "./officialScores";

const nhlFinal = {
  id: "2026020464", gameState: "OFF", gameScheduleState: "OK", startTimeUTC: "2026-12-05T18:00:00Z", venue: { default: "TD Garden" },
  tvBroadcasts: [{ network: "SN1" }], periodDescriptor: { number: 4, periodType: "OT" }, clock: { timeRemaining: "00:00", inIntermission: false },
  awayTeam: { id: 17, name: { default: "Red Wings" }, abbrev: "DET", score: 3, sog: 31, logo: "det.svg" },
  homeTeam: { id: 6, name: { default: "Bruins" }, abbrev: "BOS", score: 4, sog: 21, logo: "bos.svg" },
};

const mlbLive = {
  gamePk: "824466", gameDate: "2026-09-15T22:40:00Z", status: { abstractGameState: "Live", detailedState: "In Progress" }, venue: { name: "Great American Ball Park" },
  teams: {
    home: { score: 2, team: { id: 113, name: "Cincinnati Reds", abbreviation: "CIN", teamName: "Reds" }, leagueRecord: { wins: 70, losses: 81 } },
    away: { score: 4, team: { id: 119, name: "Los Angeles Dodgers", abbreviation: "LAD", teamName: "Dodgers" }, leagueRecord: { wins: 88, losses: 63 } },
  },
  linescore: {
    currentInning: 7, currentInningOrdinal: "7th", inningState: "Top", balls: 2, strikes: 1, outs: 1,
    offense: { first: { id: 1 }, third: { id: 3 }, batter: { id: "605141", fullName: "Mookie Betts" }, team: { id: 119 } },
    defense: { pitcher: { id: "668881", fullName: "Hunter Greene" } },
    innings: [{ home: { runs: 0 }, away: { runs: 1 } }, { home: { runs: 2 }, away: { runs: 3 } }],
  },
};

describe("official league feeds", () => {
  afterEach(() => jest.restoreAllMocks());

  it("normalizes an NHL overtime final with city names from the schedule", () => {
    const game = normalizeNhlGame(nhlFinal, new Map([["6", "Boston"], ["17", "Detroit"]]))!;
    expect(game).toMatchObject({ id: "2026020464", league: "nhl", status: "final", statusDetail: "Final/OT", periodLabel: "OT", shortName: "DET @ BOS", venue: "TD Garden", broadcast: "SN1" });
    expect(game.home).toMatchObject({ name: "Boston Bruins", shortName: "Bruins", score: 4, shots: 21, winner: true });
    expect(game.away).toMatchObject({ name: "Detroit Red Wings", winner: false });
  });

  it("normalizes a live NHL game in intermission and before puck drop", () => {
    const intermission = normalizeNhlGame({ ...nhlFinal, gameState: "LIVE", periodDescriptor: { number: 2, periodType: "REG" }, clock: { timeRemaining: "00:00", inIntermission: true } }, new Map())!;
    expect(intermission).toMatchObject({ status: "end_period", statusDetail: "End of P2" });
    const upcoming = normalizeNhlGame({ ...nhlFinal, gameState: "FUT" }, new Map())!;
    expect(upcoming).toMatchObject({ status: "pregame", periodLabel: null, clock: null });
    expect(upcoming.home.score).toBeNull();
  });

  it("normalizes a live MLB game with count, runners and matchup", () => {
    const game = normalizeMlbGame(mlbLive)!;
    expect(game).toMatchObject({ id: "824466", status: "live", statusDetail: "Top 7th", periodLabel: "Top 7th", period: 7, name: "Los Angeles Dodgers at Cincinnati Reds" });
    expect(game.situation).toMatchObject({ balls: 2, strikes: 1, outs: 1, onFirst: true, onSecond: false, onThird: true, possessionTeamId: "119" });
    expect(game.situation.batter?.name).toBe("Mookie Betts");
    expect(game.situation.pitcher?.name).toBe("Hunter Greene");
    expect(game.home).toMatchObject({ score: 2, record: "70-81", linescores: [0, 2] });
  });

  it("labels extra-inning MLB finals and postponements", () => {
    const final = normalizeMlbGame({ ...mlbLive, status: { abstractGameState: "Final", detailedState: "Final" }, linescore: { ...mlbLive.linescore, currentInning: 11 }, teams: { ...mlbLive.teams, away: { ...mlbLive.teams.away, isWinner: true } } })!;
    expect(final).toMatchObject({ status: "final", statusDetail: "Final/11" });
    expect(final.away.winner).toBe(true);
    expect(normalizeMlbGame({ ...mlbLive, status: { abstractGameState: "Preview", detailedState: "Postponed" } })!.status).toBe("postponed");
  });

  it("uses the league feed when ESPN refuses the server, and keeps ESPN's error for other leagues", async () => {
    jest.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("espn")) { return new Response("Forbidden", { status: 403 }); }
      if (url.includes("/v1/score/")) { return Response.json({ games: [nhlFinal] }); }
      if (url.includes("/v1/schedule/")) { return Response.json({ gameWeek: [{ games: [{ homeTeam: { id: 6, placeName: { default: "Boston" } }, awayTeam: { id: 17, placeName: { default: "Detroit" } } }] }] }); }
      return Response.json({ dates: [] });
    });
    const board = await liveScoreboard("nhl");
    expect(board.source).toBe("official");
    expect(board.games.map((game) => game.home.name)).toEqual(["Boston Bruins"]);
    const graded = await scoreboardForDate("nhl", "20261205");
    expect(graded[0]).toMatchObject({ status: "final", home: { score: 4 } });
    await expect(liveScoreboard("nba")).rejects.toThrow(/403/);
  });
});

describe("MLB injured list", () => {
  it("recognizes injured-list roster codes", () => {
    expect(["D7", "D10", "D15", "D60", "ILF"].every(isInjuredListCode)).toBe(true);
    expect(["A", "RM", null].some(isInjuredListCode)).toBe(false);
  });

  it("reads the injury from placement and transfer transactions", () => {
    expect(parseIlTransaction("Seattle Mariners placed RF Luke Raley on the 10-day injured list retroactive to July 31, 2026. Left forearm strain.", "2026-08-01"))
      .toMatchObject({ injury: "Left forearm strain", side: "Left" });
    expect(parseIlTransaction("Minnesota Twins transferred RHP Mike Paredes from the 15-day injured list to the 60-day injured list. Left oblique strain.", "2026-08-02"))
      .toMatchObject({ injury: "Left oblique strain" });
    expect(parseIlTransaction("Los Angeles Angels placed LHP Samy Natera Jr. on the 15-day injured list.", "2026-08-03")).toMatchObject({ injury: null, side: null });
    expect(parseIlTransaction("Los Angeles Angels activated LHP Samy Natera Jr. from the 15-day injured list.", "2026-08-09")).toBeNull();
  });
});
