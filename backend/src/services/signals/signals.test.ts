import { americanToDecimal } from "../evCalculator.service";
import { aggregate } from "../oddsAggregator.service";
import type { Selection, SideSignals } from "../oddsAggregator.service";
import type { OddsGame, RawQuote } from "../oddsTypes";
import { hasInjuryNews, noteInjuryNews, resetInjuryNews } from "./injuryNews";
import { duplicateIds, validatePositiveEv, validateSteam } from "./signalValidator";
import { centsBetween, classifySteam } from "./steamClassifier";
import type { MoveLike, SteamConfig } from "./steamClassifier";

const NOW = Date.parse("2026-11-08T19:00:00Z");
const CONFIG: SteamConfig = { windowMs: 15 * 60_000, minBooks: 3, minCents: 10, minPropCents: 15, marketWideMarkets: 4 };

const game: OddsGame = {
  id: "g1", sport: "nba", homeTeam: "Houston Rockets", awayTeam: "Memphis Grizzlies", homeAbbr: null, awayAbbr: null,
  homeLogo: null, awayLogo: null, commenceTime: "2026-11-09T00:00:00Z", status: "pregame", provider: "the-odds-api",
};

function move(book: string, from: number, to: number, minutesAgo: number, extra: Partial<MoveLike> = {}): MoveLike {
  return {
    sideId: "g1|player_points|Dillon Brooks|Over", gameId: "g1", market: "player_points", book, participant: "Dillon Brooks",
    fromAmerican: from, toAmerican: to, fromPoint: 15.5, toPoint: 15.5,
    probabilityDelta: 1 / americanToDecimal(to) - 1 / americanToDecimal(from), direction: 1, at: NOW - minutesAgo * 60_000,
    observedGapMs: 60_000, ...extra,
  };
}

const classify = (moves: Array<MoveLike>, options: { gameMoves?: Array<MoveLike>; injuryNews?: boolean; isProp?: boolean } = {}) => classifySteam({
  moves, gameMoves: options.gameMoves ?? moves, isProp: options.isProp ?? true, injuryNews: options.injuryNews ?? false, now: NOW, config: CONFIG,
});

describe("steam classifier", () => {
  it("measures moves in cents across the -100/+100 boundary", () => {
    expect(centsBetween(-110, -145)).toBe(35);
    expect(centsBetween(-105, 105)).toBe(10);
    expect(centsBetween(120, 100)).toBe(20);
  });

  it("detects steam when 3+ books move the same side far enough inside the window", () => {
    const result = classify([move("draftkings", -110, -145, 12), move("fanduel", -115, -140, 8), move("betmgm", -110, -135, 3)]);
    expect(result.status).toBe("steam");
    expect(result.badge).toBe(true);
    expect(result.books).toEqual(["betmgm", "draftkings", "fanduel"]);
    expect(result.medianCents).toBe(25);
  });

  it("calls a single book's move a confirmed price move, not steam", () => {
    const result = classify([move("draftkings", -110, -145, 5)]);
    expect(result.status).toBe("price_move");
    expect(result.badge).toBe(false);
  });

  it("calls two books possible steam", () => {
    expect(classify([move("draftkings", -110, -145, 5), move("fanduel", -110, -140, 4)]).status).toBe("possible_steam");
  });

  it("requires a bigger move for props than the threshold allows", () => {
    const result = classify([move("draftkings", -110, -120, 5), move("fanduel", -110, -120, 4), move("betmgm", -110, -122, 3)]);
    expect(result.status).toBe("possible_steam");
    expect(result.reasons.join(" ")).toMatch(/below the 15-cent threshold/);
  });

  it("labels moves that follow injury news as injury-related", () => {
    const result = classify([move("draftkings", -110, -145, 5), move("fanduel", -110, -140, 4), move("betmgm", -110, -135, 3)], { injuryNews: true });
    expect(result.status).toBe("injury_related");
    expect(result.badge).toBe(false);
  });

  it("labels game-wide re-pricing as a market adjustment", () => {
    const side = [move("draftkings", -110, -145, 5), move("fanduel", -110, -140, 4), move("betmgm", -110, -135, 3)];
    const others = ["draftkings", "fanduel", "betmgm"].flatMap((book) => ["h2h", "spreads", "totals", "player_rebounds"].map((market) => move(book, -110, -130, 4, { market, sideId: `g1|${market}` })));
    expect(classify(side, { gameMoves: [...side, ...others] }).status).toBe("market_adjustment");
  });

  it("marks conflicting directions unverified", () => {
    const result = classify([move("draftkings", -110, -145, 5), move("fanduel", -145, -110, 4, { direction: -1 })]);
    expect(result.status).toBe("unverified");
  });

  it("does not claim steam when snapshots were too far apart to time the move", () => {
    const result = classify([
      move("draftkings", -110, -145, 2, { observedGapMs: 8 * 60 * 60_000 }),
      move("fanduel", -115, -140, 2, { observedGapMs: 8 * 60 * 60_000 }),
      move("betmgm", -110, -135, 2, { observedGapMs: 60_000 }),
    ]);
    expect(result.status).toBe("unverified");
    expect(result.badge).toBe(false);
    expect(result.reasons.join(" ")).toMatch(/snapshots up to 480 min apart/);
    expect(result.moves.find((item) => item.book === "draftkings")?.observedGapMinutes).toBe(480);
  });

  it("treats an unknown snapshot gap as untimed", () => {
    const moves = ["draftkings", "fanduel", "betmgm"].map((book) => move(book, -110, -145, 2, { observedGapMs: undefined }));
    expect(classify(moves).status).toBe("unverified");
  });

  it("expires steam once the window passes after the refresh", () => {
    const moves = ["draftkings", "fanduel", "betmgm"].map((book) => move(book, -110, -145, 2));
    expect(classify(moves).status).toBe("steam");
    expect(classifySteam({ moves, gameMoves: moves, isProp: true, injuryNews: false, now: NOW + 60 * 60_000, config: CONFIG }).status).toBe("none");
  });

  it("ignores moves outside the window", () => {
    expect(classify([move("draftkings", -110, -145, 30)]).status).toBe("none");
  });
});

function q(partial: Partial<RawQuote> & Pick<RawQuote, "book" | "selection" | "american">): RawQuote {
  return {
    gameId: "g1", sport: "nba", market: "h2h", participant: "", point: null, bookUpdatedAt: new Date(NOW).toISOString(),
    decimal: americanToDecimal(partial.american), ...partial,
  };
}

function noSignals(): SideSignals {
  return { steam: false, sharp: false, reverse: false, moves: 0, lastMoveAt: null };
}

function board(quotes: Array<RawQuote>, options: { now?: number; status?: OddsGame["status"]; signals?: (id: string) => SideSignals } = {}) {
  return aggregate({
    games: new Map([["g1", { ...game, status: options.status ?? "pregame" }]]), quotes, lineStates: new Map(),
    signals: options.signals ?? noSignals, sharpBook: "pinnacle", now: options.now ?? NOW,
  }).selections;
}

function rockets(selections: Array<Selection>): Selection {
  const found = selections.find((selection) => selection.selection === "Houston Rockets");
  if (!found) { throw new Error("Rockets selection missing"); }
  return found;
}

function prop(book: string, selection: string, american: number, point: number): RawQuote {
  return q({ book, selection, american, point, market: "player_points", participant: "Jabari Smith Jr." });
}

function evidence(toPoints: Array<number | null>): SideSignals {
  const books = ["draftkings", "fanduel", "betmgm"];
  const moves = toPoints.map((toPoint, index) => move(books.at(index) ?? "book", -110, -145, 2, { toPoint, fromPoint: toPoint }));
  return { steam: true, sharp: false, reverse: false, moves: moves.length, lastMoveAt: new Date(NOW - 120_000).toISOString(), steamAssessment: classify(moves, { isProp: false }) };
}

describe("positive EV validation", () => {
  // Pinnacle no-vig: 50/50. DraftKings +120 on the Rockets => EV = 0.5 × 1.2 − 0.5 × 1 = +10%.
  const evenMarket = [
    q({ book: "pinnacle", selection: "Houston Rockets", american: -105 }),
    q({ book: "pinnacle", selection: "Memphis Grizzlies", american: -105 }),
    q({ book: "draftkings", selection: "Houston Rockets", american: 120 }),
    q({ book: "draftkings", selection: "Memphis Grizzlies", american: -140 }),
  ];

  it("passes a genuine edge and computes EV with the stated formula", () => {
    const selection = rockets(board(evenMarket));
    expect(selection.ev).toBeCloseTo(0.1, 6);
    expect(selection.validation.ev?.valid).toBe(true);
    expect(selection.tier).toBe("elite");
    expect(selection.validation.ev?.checks.find((check) => check.check === "ev_math")?.detail).toMatch(/= 10\.00%/);
  });

  it("does not badge a better price that has no edge over the fair price", () => {
    const selections = board([
      q({ book: "pinnacle", selection: "Houston Rockets", american: -105 }),
      q({ book: "pinnacle", selection: "Memphis Grizzlies", american: -105 }),
      q({ book: "draftkings", selection: "Houston Rockets", american: -102 }),
      q({ book: "fanduel", selection: "Houston Rockets", american: -110 }),
    ]);
    expect(rockets(selections).tier).toBeNull();
  });

  it("rejects an edge on a game that has already started under a stale pregame status", () => {
    const selection = rockets(board(evenMarket, { now: Date.parse("2026-11-09T01:00:00Z") }));
    expect(selection.validation.ev?.rejectedBy).toContain("event_timing");
    expect(selection.tier).toBeNull();
  });

  it("rejects a final event", () => {
    expect(rockets(board(evenMarket, { status: "final" })).validation.ev?.valid).toBe(false);
  });

  it("rejects implausibly large edges as likely stale lines", () => {
    const selections = board([
      q({ book: "pinnacle", selection: "Houston Rockets", american: -105 }),
      q({ book: "pinnacle", selection: "Memphis Grizzlies", american: -105 }),
      q({ book: "draftkings", selection: "Houston Rockets", american: 200 }),
    ]);
    expect(rockets(selections).validation.ev?.rejectedBy).toContain("plausibility");
  });

  it("never compares Over 15.5 with Over 17.5", () => {
    const selections = board([
      prop("pinnacle", "Over", -110, 15.5), prop("pinnacle", "Under", -110, 15.5),
      prop("draftkings", "Over", -115, 15.5), prop("draftkings", "Under", -105, 15.5),
      prop("fanduel", "Over", -112, 15.5), prop("fanduel", "Under", -108, 15.5),
      prop("betmgm", "Over", 180, 17.5), prop("betmgm", "Under", -240, 17.5),
    ]);
    const over = selections.find((selection) => selection.selection === "Over")!;
    expect(over.point).toBe(15.5);
    expect(over.best?.book).not.toBe("betmgm");
    expect(over.books.find((price) => price.book === "betmgm")?.ev).toBeNull();

    // Even if a mismatched price were handed to the validator directly, it is rejected.
    const forged: Selection = { ...over, ev: 0.2, best: { book: "betmgm", american: 180, decimal: 2.8 },
      books: over.books.map((price) => price.book === "betmgm" ? { ...price, atLine: true } : price) };
    expect(validatePositiveEv(forged, game, NOW).rejectedBy).toContain("line_consistency");
  });

  it("flags duplicate selections on a board", () => {
    expect([...duplicateIds([{ id: "a" }, { id: "b" }, { id: "a" }])]).toEqual(["a"]);
  });
});

describe("steam validation", () => {
  const quotes = [
    q({ book: "pinnacle", selection: "Houston Rockets", american: -150 }),
    q({ book: "pinnacle", selection: "Memphis Grizzlies", american: 130 }),
    q({ book: "draftkings", selection: "Houston Rockets", american: -145 }),
    q({ book: "draftkings", selection: "Memphis Grizzlies", american: 125 }),
  ];

  it("shows the Steam badge with sufficient, consistent pregame evidence", () => {
    const selection = board(quotes, { signals: () => evidence([null, null, null]) }).find((item) => item.selection === "Houston Rockets")!;
    expect(selection.signals.steam).toBe(true);
    expect(selection.validation.steam?.valid).toBe(true);
  });

  it("drops the badge for in-play markets", () => {
    const selection = board(quotes, { status: "live", signals: () => evidence([null, null, null]) }).find((item) => item.selection === "Houston Rockets")!;
    expect(selection.signals.steam).toBe(false);
  });

  it("rejects steam built from books at different lines", () => {
    const selection = board(quotes).find((item) => item.selection === "Houston Rockets")!;
    const signals = evidence([15.5, 15.5, 17.5]);
    expect(validateSteam(selection, signals.steamAssessment, game, NOW).rejectedBy).toContain("line_consistency");
  });

  it("rejects a bare steam flag with no evidence", () => {
    const selection = board(quotes).find((item) => item.selection === "Houston Rockets")!;
    expect(validateSteam(selection, undefined, game, NOW).valid).toBe(false);
  });
});

describe("injury news", () => {
  afterEach(() => resetInjuryNews());

  it("matches player and team names regardless of case and accents", () => {
    noteInjuryNews("nba", ["Jabari Smith Jr.", "Houston Rockets"], NOW - 10 * 60_000);
    expect(hasInjuryNews("nba", ["jabari smith jr"], 60 * 60_000, NOW)).toBe(true);
    expect(hasInjuryNews("nba", ["Houston Rockets"], 5 * 60_000, NOW)).toBe(false);
    expect(hasInjuryNews("nfl", ["Houston Rockets"], 60 * 60_000, NOW)).toBe(false);
  });
});
