import type { TeamRow } from "./stats.service";
import type { OddsGame } from "./oddsTypes";
import { findTeam, slateGames } from "./gamesOfDay.service";

const game = (id: string, iso: string, status: OddsGame["status"] = "pregame"): OddsGame => ({ id, sport: "nba", homeTeam: "A", awayTeam: "B", homeAbbr: null, awayAbbr: null, homeLogo: null, awayLogo: null, commenceTime: iso, status, provider: "the-odds-api" });

describe("Games of the Day helpers", () => {
  const now = Date.parse("2026-11-27T20:00:00Z");

  it("picks the first US Eastern day with a real slate", () => {
    // Two late games tonight (ET), five tomorrow: tomorrow is the slate.
    const games = [
      game("t1", "2026-11-28T02:00:00Z"), game("t2", "2026-11-28T03:00:00Z"),
      ...[0, 1, 2, 3, 4].map((i) => game(`m${i}`, `2026-11-29T0${i}:00:00Z`)),
      game("done", "2026-11-27T18:00:00Z", "final"),
    ];
    const slate = slateGames(games, now);
    expect(slate.date).toBe("2026-11-28");
    expect(slate.games.map((g) => g.id)).toEqual(["m0", "m1", "m2", "m3", "m4"]);
  });

  it("uses a small slate when nothing bigger is coming soon, and nothing when no games", () => {
    expect(slateGames([game("t1", "2026-11-28T02:00:00Z")], now).games).toHaveLength(1);
    expect(slateGames([game("far", "2026-12-15T02:00:00Z")], now)).toEqual({ date: null, games: [] });
    expect(slateGames([], now)).toEqual({ date: null, games: [] });
  });

  it("matches sportsbook team names to ESPN teams", () => {
    const teams = [{ id: "2", name: "Boston Celtics", shortName: "Celtics" }, { id: "15", name: "Milwaukee Bucks", shortName: "Bucks" }] as Array<TeamRow>;
    expect(findTeam(teams, "Boston Celtics")?.id).toBe("2");
    expect(findTeam(teams, "Milwaukee Bucks")?.id).toBe("15");
    expect(findTeam(teams, "Los Angeles Lakers")).toBeUndefined();
  });
});
