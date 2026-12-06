import { fetchScoreboardForDate } from "../providers/espnLive";
import type { League } from "../providers/espnStats";
import { qualifies, rateBet } from './betRankingEngine';
import type { BetCandidate, BetRating, CandidateKind } from './betRankingEngine';
import { getInjuryReport } from "./injury.service";
import { teamNameMatches } from "./injuryImpact.service";
import { teamRanks } from "./ncaa.service";
import { bookByKey, getBooks } from "./oddsCatalog";
import type { Selection } from "./oddsAggregator.service";
import { getBoard, getPlayerProps, oddsSnapshot, providerMode } from "./odds.service";
import type { OddsGame } from "./oddsTypes";
import { blendProbability, calibrated, calibrateToMarket, coverProbability, INJURY_PRICED_IN, LEAGUE_PARAMS, overProbability, parseRecord, projectGame, projectProp } from './projectionEngine';
import type { GameProjection, MarketCalibration, TeamInput } from './projectionEngine';
import { attachResearch, buildPropRows } from "./propResearch.service";
import { rewardDay } from "./rewards.service";
import { cached } from "./statsCache";
import { getLeagueStats } from './stats.service';
import type { TeamRow } from './stats.service';

/**
 * Games of the Day: for each league, the most compelling game on the next slate and the best bets
 * (overall, underdog, total, player prop, same game parlay), ranked by the Best Bet engine from real
 * sportsbook prices (The Odds API board, ESPN DraftKings fallback), ESPN team stats, the injury impact
 * model, line-movement signals and prop game logs. Nothing is shown when the data isn't there.
 */

export const GOTD_LEAGUES: Array<League> = ["nba", "nfl", "mlb", "nhl", "ncaab"];
export const GOTD_REFRESH_MINUTES = 15;
export const NO_PICKS_MESSAGE = "No qualifying Games of the Day available.";
const LEAGUE_LABEL: Record<League, string> = { nba: "NBA", nfl: "NFL", mlb: "MLB", nhl: "NHL", ncaab: "NCAA Men's Basketball" };
/** Slates further out than this are not "of the day". */
const MAX_DAYS_AHEAD = 4;

/** What each league's model actually uses, and what the brief asked for that no integration provides. */
const MODEL_INPUTS: Record<League, { used: Array<string>; unavailable: Array<string> }> = {
  nba: { used: ["Scoring margin", "Last 10 form", "Offensive, defensive and net rating", "Pace", "Home/away splits", "Rest (back-to-backs)", "Injury impact", "Line movement (steam, sharp book, reverse moves)", "No-vig market consensus"], unavailable: ["ATS record", "Public betting %", "Sharp money % (line-movement signals are used instead)"] },
  nfl: { used: ["Scoring margin", "Last 10 form", "Yards per play (offense and defense)", "Turnover differential", "Home/away splits", "Injury impact", "Line movement (steam, sharp book, reverse moves)", "No-vig market consensus"], unavailable: ["EPA", "DVOA", "Success rate", "Public vs sharp %"] },
  mlb: { used: ["Run differential", "Last 10 form", "Team ERA", "Bullpen ERA", "OPS", "Home/away splits", "Injury impact", "Line movement (steam, sharp book, reverse moves)", "No-vig market consensus"], unavailable: ["Probable pitching matchup", "FIP", "wRC+", "Weather"] },
  nhl: { used: ["Goal differential", "Last 10 form", "Power play %", "Penalty kill %", "Team save %", "Rest (back-to-backs)", "Injury impact", "Line movement (steam, sharp book, reverse moves)", "No-vig market consensus"], unavailable: ["Expected goals", "Confirmed starting goalies"] },
  ncaab: { used: ["Scoring margin", "NET and AP rankings", "Offensive, defensive and net rating", "Tempo", "Home court", "Last 10 form", "Injury impact", "Line movement (steam, sharp book, reverse moves)", "No-vig market consensus"], unavailable: ["ATS record and strength of schedule (shown on team pages, not in the model)"] },
};

export interface BookQuote { key: string; name: string; american: number; decimal: number; point: number | null; atLine: boolean; isBest: boolean; ev: number | null }
export interface SlipLegOut { sport: League; gameId: string; selectionId: string; book: string; bookName: string; american: number; label: string; event: string }

export interface BetPick extends BetRating {
  id: string;
  kind: CandidateKind;
  label: string;
  market: string;
  game: { id: string; label: string; start: string };
  book: { key: string; name: string };
  american: number;
  decimal: number;
  line: number | null;
  /** The model's number in words: "Celtics -7.0", "Total 228.4", "31.2 points". */
  projection: string;
  modelProbability: number;
  marketProbability: number | null;
  edgePoints: number | null;
  reasons: Array<string>;
  comparison: Array<BookQuote>;
  legs: Array<SlipLegOut>;
}

export interface TeamSide {
  name: string; abbr: string | null; logo: string | null; record: string; last10: string; venueRecord: string;
  ratingPerGame: number; injuryAdjustment: number; injuredPlayers: Array<string>; backToBack: boolean; rank: number | null;
  metrics: Array<{ label: string; value: string }>;
}

export interface GameOfDay {
  game: { id: string; label: string; start: string };
  home: TeamSide;
  away: TeamSide;
  currentLine: string | null;
  total: number | null;
  modelLine: string;
  modelTotal: number;
  homeWinProbability: number;
  recommended: BetPick | null;
  reasons: Array<string>;
}

export interface LeagueGamesOfDay {
  league: League;
  label: string;
  status: "ok" | "no_games" | "no_picks" | "unavailable";
  message: string | null;
  slateDate: string | null;
  gamesEvaluated: number;
  gameOfDay: GameOfDay | null;
  bestBets: { overall: BetPick | null; underdog: BetPick | null; total: BetPick | null; prop: BetPick | null; sgp: BetPick | null };
  propNote: string | null;
  inputs: { used: Array<string>; unavailable: Array<string> };
  oddsSource: string | null;
  oddsUpdatedAt: string | null;
  updatedAt: string;
  nextRefreshAt: string;
}

const round = (value: number, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;
const fmtPoint = (point: number) => (point > 0 ? `+${point}` : point === 0 ? "PK" : String(point));
const fmtAmerican = (american: number) => (american > 0 ? `+${american}` : String(american));
const bookName = (key: string) => bookByKey(key)?.name ?? key;
const nick = (name: string) => name.split(" ").at(-1) ?? name;

/* ---------- Team matching and inputs ---------- */

export function findTeam(teams: Array<TeamRow>, oddsName: string): TeamRow | undefined {
  const lower = oddsName.toLowerCase().trim();
  return teams.find((team) => team.name.toLowerCase() === lower)
    ?? teams.find((team) => teamNameMatches(oddsName, team.shortName, team.name))
    ?? teams.find((team) => lower.startsWith(`${team.shortName.toLowerCase()} `) && team.shortName.length > 3);
}

interface TeamContext { injuries: Map<string, { adjustment: number; players: Array<string> }>; backToBack: Set<string>; ranks: Map<string, number> }

function teamInput(team: TeamRow, venue: "home" | "away", context: TeamContext, league: League): TeamInput | null {
  const pf = team.values.pointsForPerGame;
  const pa = team.values.pointsAgainstPerGame;
  if (pf === null || pf === undefined || pa === null || pa === undefined || team.gamesPlayed < 1) { return null; }
  const venueRecord = parseRecord(venue === "home" ? team.home : team.away);
  const injury = context.injuries.get(team.id);
  // A team can't lose more than half a standard deviation of margin to injuries in this model.
  const cap = LEAGUE_PARAMS[league].marginSigma / 2;
  return {
    name: team.name,
    pointsFor: pf,
    pointsAgainst: pa,
    gamesPlayed: team.gamesPlayed,
    seasonWinPct: team.winPct,
    last10: parseRecord(team.last10),
    venueWinPct: venueRecord ? venueRecord.wins / venueRecord.games : null,
    injuryAdjustment: Math.max(-cap, (injury?.adjustment ?? 0) * INJURY_PRICED_IN),
    backToBack: context.backToBack.has(team.id),
  };
}

const METRICS: Record<League, Array<{ key: string; label: string; format: "dec1" | "dec2" | "pct1" | "rate3" | "signed" }>> = {
  nba: [{ key: "netRating", label: "Net rating", format: "signed" }, { key: "offRating", label: "Off. rating", format: "dec1" }, { key: "defRating", label: "Def. rating", format: "dec1" }, { key: "pace", label: "Pace", format: "dec1" }],
  nfl: [{ key: "yardsPerPlay", label: "Yards/play", format: "dec2" }, { key: "yardsPerPlayAllowed", label: "Yards/play allowed", format: "dec2" }, { key: "turnoverDiff", label: "Turnover diff.", format: "signed" }],
  mlb: [{ key: "era", label: "Team ERA", format: "dec2" }, { key: "bullpenEra", label: "Bullpen ERA", format: "dec2" }, { key: "ops", label: "OPS", format: "rate3" }],
  nhl: [{ key: "powerPlayPct", label: "Power play", format: "pct1" }, { key: "penaltyKillPct", label: "Penalty kill", format: "pct1" }, { key: "savePct", label: "Save %", format: "rate3" }],
  ncaab: [{ key: "netRating", label: "Net rating", format: "signed" }, { key: "offRating", label: "Off. rating", format: "dec1" }, { key: "defRating", label: "Def. rating", format: "dec1" }, { key: "pace", label: "Tempo", format: "dec1" }],
};

function fmtMetric(value: number, format: string): string {
  if (format === "pct1") { return `${value.toFixed(1)}%`; }
  if (format === "rate3") { return value.toFixed(3).replace(/^0/, ""); }
  if (format === "signed") { return `${value > 0 ? "+" : ""}${value.toFixed(1)}`; }
  return value.toFixed(format === "dec2" ? 2 : 1);
}

function teamSide(team: TeamRow, input: TeamInput, venue: "home" | "away", context: TeamContext, league: League, projection: GameProjection): TeamSide {
  const strength = venue === "home" ? projection.home : projection.away;
  return {
    name: team.name, abbr: team.abbr || null, logo: team.logo, record: team.record, last10: team.last10, venueRecord: venue === "home" ? team.home : team.away,
    ratingPerGame: strength.rating, injuryAdjustment: round(input.injuryAdjustment), injuredPlayers: context.injuries.get(team.id)?.players ?? [],
    backToBack: input.backToBack, rank: context.ranks.get(team.id) ?? null,
    metrics: METRICS[league].flatMap((metric) => {
      const value = team.values[metric.key];
      return value === null || value === undefined ? [] : [{ label: metric.label, value: fmtMetric(value, metric.format) }];
    }),
  };
}

/* ---------- Candidates ---------- */

interface Candidate { selection: Selection; pick: BetPick }

function movement(selection: Selection): { toward: boolean; against: boolean } {
  const moves = selection.books.map((book) => book.probabilityMove).filter((move): move is number => move !== null);
  const average = moves.length ? moves.reduce((a, b) => a + b, 0) / moves.length : 0;
  return { toward: selection.signals.steam || selection.signals.sharp || selection.signals.reverse, against: average < -0.015 };
}

function comparison(selection: Selection, probabilityAt: (point: number | null) => number | null): Array<BookQuote> {
  return selection.books.filter((book) => book.priced)
    .map((book) => {
      const p = probabilityAt(book.point);
      return { key: book.book, name: bookName(book.book), american: book.american, decimal: book.decimal, point: book.point, atLine: book.atLine, isBest: book.isBest, ev: p === null ? null : round(p * book.decimal - 1, 4) };
    })
    .sort((a, b) => (b.ev ?? -9) - (a.ev ?? -9) || b.decimal - a.decimal);
}

function slipLeg(league: League, selection: Selection, label: string, event: string): SlipLegOut | null {
  if (!selection.best) { return null; }
  return { sport: league, gameId: selection.gameId, selectionId: selection.id, book: selection.best.book, bookName: bookName(selection.best.book), american: selection.best.american, label, event };
}

interface GameEval {
  game: OddsGame; home: TeamRow; away: TeamRow; homeInput: TeamInput; awayInput: TeamInput; projection: GameProjection;
  candidates: Array<Candidate>; selections: Array<Selection>;
}

function evaluateGame(league: League, game: OddsGame, selections: Array<Selection>, home: TeamRow, away: TeamRow, homeInput: TeamInput, awayInput: TeamInput, hasInjuryData: boolean, calibration: MarketCalibration): GameEval {
  const params = LEAGUE_PARAMS[league];
  const projection = calibrated(league, projectGame(league, homeInput, awayInput), calibration);
  const label = `${game.awayTeam} @ ${game.homeTeam}`;
  const gameRef = { id: game.id, label, start: game.commenceTime };
  const lines = selections.filter((s) => s.category === "game" && s.period === "game" && (s.type === "moneyline" || s.type === "spread" || s.type === "total") && s.best && s.fair);
  const candidates: Array<Candidate> = [];
  for (const selection of lines) {
    const isHome = selection.selection === game.homeTeam;
    const sideMargin = isHome ? projection.margin : -projection.margin;
    const best = selection.books.find((book) => book.book === selection.best!.book && book.priced);
    const point = best?.point ?? selection.point;
    let kind: CandidateKind;
    let probabilityAt: (pt: number | null) => number | null;
    let edgePoints: number | null;
    let edgeScale: number;
    let pickLabel: string;
    let projectionText: string;
    const fav = projection.margin >= 0 ? game.homeTeam : game.awayTeam;
    const modelLine = `${nick(fav)} -${Math.abs(projection.margin).toFixed(1)}`;
    if (selection.type === "moneyline") {
      kind = "moneyline";
      const p = isHome ? projection.homeWinProbability : 1 - projection.homeWinProbability;
      probabilityAt = () => p;
      // A moneyline's edge is the probability gap (handled by the ranking engine), not the margin.
      edgePoints = null; edgeScale = params.marginSigma;
      pickLabel = `${selection.selection} ML`;
      projectionText = `${modelLine} (${(p * 100).toFixed(0)}% to win)`;
    } else if (selection.type === "spread") {
      if (point === null) { continue; }
      kind = "spread";
      probabilityAt = (pt) => (pt === null ? null : coverProbability(sideMargin, pt, params.marginSigma));
      edgePoints = round(sideMargin + point, 1); edgeScale = params.marginSigma;
      pickLabel = `${selection.selection} ${fmtPoint(point)}`;
      projectionText = modelLine;
    } else {
      if (point === null) { continue; }
      kind = "total";
      const over = selection.selection.toLowerCase() === "over";
      probabilityAt = (pt) => (pt === null ? null : over ? overProbability(projection.total, pt, params.totalSigma) : 1 - overProbability(projection.total, pt, params.totalSigma));
      edgePoints = round(over ? projection.total - point : point - projection.total, 1); edgeScale = params.totalSigma;
      pickLabel = `${over ? "Over" : "Under"} ${point}`;
      projectionText = `Total ${projection.total.toFixed(1)}`;
    }
    const modelProbability = probabilityAt(point)!;
    const marketProbability = selection.fair?.probability ?? null;
    const probability = blendProbability(modelProbability, marketProbability, params.modelWeight, projection.sampleGames);
    const move = movement(selection);
    const candidate: BetCandidate = {
      kind, probability, modelProbability, marketProbability, decimal: selection.best!.decimal, books: selection.fair?.books ?? 1, sampleGames: projection.sampleGames,
      edgePoints, edgeScale, movementToward: move.toward, movementAgainst: move.against, injuryData: hasInjuryData,
    };
    const rating = rateBet(candidate);
    // Per-book EV uses the same blend at each book's own line.
    const quotes = comparison(selection, (pt) => {
      const m = probabilityAt(pt);
      return m === null ? null : blendProbability(m, marketProbability, params.modelWeight, projection.sampleGames);
    });
    const leg = slipLeg(league, selection, `${pickLabel} · ${selection.marketLabel}`, label);
    candidates.push({
      selection,
      pick: {
        ...rating, id: `${selection.id}|${selection.best!.book}`, kind, label: pickLabel, market: selection.marketLabel, game: gameRef,
        book: { key: selection.best!.book, name: bookName(selection.best!.book) }, american: selection.best!.american, decimal: selection.best!.decimal, line: point,
        projection: projectionText, modelProbability: round(modelProbability, 4), marketProbability: marketProbability === null ? null : round(marketProbability, 4),
        edgePoints, reasons: [], comparison: quotes, legs: leg ? [leg] : [],
      },
    });
  }
  return { game, home, away, homeInput, awayInput, projection, candidates, selections };
}

/* ---------- Reasons ---------- */

function reasonsFor(league: League, evalGame: GameEval, pick: BetPick | null, context: TeamContext): Array<string> {
  const { game, home, away, projection, homeInput, awayInput } = evalGame;
  const params = LEAGUE_PARAMS[league];
  const reasons: Array<string> = [];
  const sideIsHome = pick ? pick.label.startsWith(game.homeTeam) : projection.margin >= 0;
  const [side, other, sideInput, otherInput] = sideIsHome ? [home, away, homeInput, awayInput] : [away, home, awayInput, homeInput];
  const isTotal = pick?.kind === "total";
  if (!isTotal) {
    const formSide = parseRecord(side.last10); const formOther = parseRecord(other.last10);
    // Only cite form when it supports the pick.
    if (formSide && (!formOther || formSide.wins / formSide.games >= formOther.wins / formOther.games)) { reasons.push(`${side.shortName || side.name} ${side.last10} in their last 10${other.last10 ? ` (${other.shortName || other.name} ${other.last10})` : ""}`); }
    if (otherInput.backToBack && !sideInput.backToBack) { reasons.push(`${other.shortName || other.name} on a back-to-back (played yesterday)`); }
    const gap = sideInput.injuryAdjustment - otherInput.injuryAdjustment;
    const injuredOther = context.injuries.get(other.id)?.players ?? [];
    if (gap > params.marginSigma * 0.06 && injuredOther.length) { reasons.push(`Injury advantage: ${other.shortName || other.name} without ${injuredOther.slice(0, 2).join(", ")} (${otherInput.injuryAdjustment.toFixed(1)} ${params.unit}/game)`); }
    const ranked = context.ranks.get(side.id);
    const otherRank = context.ranks.get(other.id);
    if (league === "ncaab" && ranked && ranked <= 50) { reasons.push(`${side.shortName || side.name} NET #${ranked}${otherRank ? ` vs #${otherRank}` : ""}`); }
    if (league === "nba" || league === "ncaab") {
      const a = side.values.netRating; const b = other.values.netRating;
      if (a !== null && a !== undefined && b !== null && b !== undefined && a > b) { reasons.push(`Net rating ${fmtMetric(a, "signed")} vs ${fmtMetric(b, "signed")}`); }
    } else if (league === "nfl") {
      const a = side.values.yardsPerPlay; const b = other.values.yardsPerPlayAllowed;
      if (a && b) { reasons.push(`${side.shortName || side.name} gain ${a.toFixed(2)} yards/play; ${other.shortName || other.name} allow ${b.toFixed(2)}`); }
    } else if (league === "mlb") {
      const a = side.values.bullpenEra; const b = other.values.bullpenEra;
      if (a && b && a < b) { reasons.push(`Bullpen ERA ${a.toFixed(2)} vs ${b.toFixed(2)}`); }
    } else if (league === "nhl") {
      const pp = side.values.powerPlayPct; const pk = other.values.penaltyKillPct;
      if (pp && pk) { reasons.push(`Power play ${pp.toFixed(1)}% against a ${pk.toFixed(1)}% penalty kill`); }
    }
  } else {
    const pace = home.values.pace; const paceAway = away.values.pace;
    if ((league === "nba" || league === "ncaab") && pace && paceAway) { reasons.push(`Pace ${pace.toFixed(1)} and ${paceAway.toFixed(1)} possessions`); }
    reasons.push(`Scoring: ${home.shortName || home.name} ${homeInput.pointsFor.toFixed(1)} for / ${homeInput.pointsAgainst.toFixed(1)} against, ${away.shortName || away.name} ${awayInput.pointsFor.toFixed(1)} / ${awayInput.pointsAgainst.toFixed(1)}`);
  }
  if (pick) {
    if (pick.kind === "spread" || pick.kind === "moneyline") { reasons.push(`Model ${pick.projection.split(" (")[0]} vs market ${pick.kind === "spread" ? pick.label : `${pick.label} ${fmtAmerican(pick.american)}`}${pick.edgePoints !== null && pick.kind === "spread" ? ` (${pick.edgePoints > 0 ? "+" : ""}${pick.edgePoints} ${params.unit})` : ""}`); }
    if (pick.kind === "total") { reasons.push(`Model total ${projection.total.toFixed(1)} vs ${pick.line} (${pick.edgePoints !== null && pick.edgePoints > 0 ? "+" : ""}${pick.edgePoints} ${params.unit})`); }
    const selection = evalGame.candidates.find((c) => c.pick.id === pick.id)?.selection;
    if (selection?.signals.steam) { reasons.push("Steam move toward this side across books"); }
    else if (selection?.signals.sharp) { reasons.push("Sharp-book line moved toward this side"); }
    else if (selection?.signals.reverse) { reasons.push("Reverse line movement toward this side (estimated)"); }
    if (pick.ev > 0) { reasons.push(`Positive line value: ${fmtAmerican(pick.american)} at ${pick.book.name} (${(pick.ev * 100).toFixed(1)}% EV)`); }
  }
  return reasons.slice(0, 6);
}

/* ---------- Props ---------- */

async function bestProp(league: League, slateIds: Set<string>, games: Map<string, OddsGame>, selections: Array<Selection>, attempt: { tried: boolean; error: string | null }): Promise<{ pick: BetPick | null; note: string | null }> {
  const propSelections = selections.filter((s) => s.category === "prop" && s.type === "prop_ou" && slateIds.has(s.gameId));
  if (!propSelections.length) {
    if (providerMode() !== "the-odds-api") { return { pick: null, note: "Player props need The Odds API (ODDS_API_KEY)." }; }
    if (attempt.error) { return { pick: null, note: `Player props couldn't be loaded (${attempt.error}). Try Refresh again in a few minutes.` }; }
    if (attempt.tried) { return { pick: null, note: "Sportsbooks haven't posted player props for this slate yet." }; }
    return { pick: null, note: "No player prop prices loaded for this slate yet. Use Refresh to load props for the Game of the Day." };
  }
  const rows = buildPropRows(propSelections, games)
    .filter((row) => row.line !== null && row.over?.best && row.under?.best && row.over.fair && row.under.fair)
    .sort((a, b) => Math.max(b.over?.ev ?? -1, b.under?.ev ?? -1) - Math.max(a.over?.ev ?? -1, a.under?.ev ?? -1))
    .slice(0, 20);
  if (!rows.length) { return { pick: null, note: "No player prop with two-sided prices to compare yet." }; }
  await attachResearch(league, rows, games, 20).catch(() => undefined);
  let best: BetPick | null = null;
  for (const row of rows) {
    if (!row.research || row.line === null) { continue; }
    const proj = projectProp({ recent: row.research.recent, averageL10: row.research.averageL10, averageSeason: row.research.averageSeason, line: row.line });
    if (!proj) { continue; }
    for (const [side, over] of [[row.over!, true], [row.under!, false]] as const) {
      const model = over ? proj.overProbability : 1 - proj.overProbability;
      const market = side.fair!.probability;
      const probability = blendProbability(model, market, 0.45, row.research.season.games);
      const edgePoints = round(over ? proj.projection - row.line : row.line - proj.projection, 1);
      const rating = rateBet({ kind: "prop", probability, modelProbability: model, marketProbability: market, decimal: side.best!.decimal, books: side.fair!.books, sampleGames: row.research.season.games, edgePoints, edgeScale: proj.sigma, movementToward: side.signals.steam || side.signals.sharp, movementAgainst: false, injuryData: false });
      if (!qualifies(rating) || (best && rating.score <= best.score)) { continue; }
      const label = `${row.player} ${over ? "Over" : "Under"} ${row.line} ${row.marketLabel}`;
      const game = games.get(row.gameId);
      const r = row.research;
      best = {
        ...rating, id: `${side.selectionId}|${side.best!.book}`, kind: "prop", label, market: row.marketLabel,
        game: { id: row.gameId, label: row.game, start: row.commenceTime ?? game?.commenceTime ?? "" },
        book: { key: side.best!.book, name: bookName(side.best!.book) }, american: side.best!.american, decimal: side.best!.decimal, line: row.line,
        projection: `${proj.projection} ${row.marketLabel.toLowerCase()}`, modelProbability: round(model, 4), marketProbability: round(market, 4), edgePoints,
        reasons: [
          `Projection ${proj.projection} vs line ${row.line} (${edgePoints > 0 ? "+" : ""}${edgePoints})`,
          ...(r.l10.games ? [`Hit the over in ${r.l10.hits} of last ${r.l10.games}`] : []),
          ...(r.averageSeason !== null ? [`Season average ${r.averageSeason.toFixed(1)}${r.averageL10 !== null ? `, last 10 ${r.averageL10.toFixed(1)}` : ""}`] : []),
          ...(r.vsOpponent.games ? [`Over in ${r.vsOpponent.hits} of ${r.vsOpponent.games} vs this opponent`] : []),
          `${fmtAmerican(side.best!.american)} at ${bookName(side.best!.book)} (${(rating.ev * 100).toFixed(1)}% EV)`,
        ],
        comparison: side.books.filter((book) => book.priced).map((book) => ({ key: book.book, name: bookName(book.book), american: book.american, decimal: 1 + (book.american > 0 ? book.american / 100 : 100 / -book.american), point: book.point, atLine: book.atLine, isBest: book.isBest, ev: book.atLine ? round(probability * (1 + (book.american > 0 ? book.american / 100 : 100 / -book.american)) - 1, 4) : null })).sort((a, b) => b.decimal - a.decimal),
        legs: [{ sport: league, gameId: row.gameId, selectionId: side.selectionId, book: side.best!.book, bookName: bookName(side.best!.book), american: side.best!.american, label, event: row.game }],
      };
    }
  }
  return { pick: best, note: best ? null : "No player prop clears the model at current prices." };
}

/* ---------- League build ---------- */

function sgpFor(league: League, evalGame: GameEval): BetPick | null {
  const positive = evalGame.candidates.filter((c) => c.pick.ev > 0).sort((a, b) => b.pick.score - a.pick.score);
  const side = positive.find((c) => c.pick.kind === "spread" || c.pick.kind === "moneyline");
  const total = positive.find((c) => c.pick.kind === "total");
  if (!side || !total) { return null; }
  // Independent legs: the slip prices same game parlays this way too.
  const probability = side.pick.winProbability * total.pick.winProbability;
  const decimal = side.pick.decimal * total.pick.decimal;
  const rating = rateBet({
    kind: "parlay", probability, modelProbability: side.pick.modelProbability * total.pick.modelProbability,
    marketProbability: side.pick.marketProbability !== null && total.pick.marketProbability !== null ? side.pick.marketProbability * total.pick.marketProbability : null,
    decimal, books: Math.min(side.selection.fair?.books ?? 1, total.selection.fair?.books ?? 1), sampleGames: evalGame.projection.sampleGames,
    edgePoints: null, edgeScale: null, movementToward: false, movementAgainst: false, injuryData: true,
  });
  if (!qualifies(rating)) { return null; }
  const american = decimal >= 2 ? Math.round((decimal - 1) * 100) : Math.round(-100 / (decimal - 1));
  return {
    ...rating, id: `sgp|${side.pick.id}|${total.pick.id}`, kind: "parlay", label: `${side.pick.label} + ${total.pick.label}`, market: "Same game parlay",
    game: side.pick.game, book: side.pick.book, american, decimal: round(decimal, 3), line: null,
    projection: `${side.pick.projection.split(" (")[0]} · ${total.pick.projection}`, modelProbability: round(side.pick.modelProbability * total.pick.modelProbability, 4),
    marketProbability: rating.winProbability, edgePoints: null,
    reasons: [`Leg 1: ${side.pick.label} (${(side.pick.ev * 100).toFixed(1)}% EV)`, `Leg 2: ${total.pick.label} (${(total.pick.ev * 100).toFixed(1)}% EV)`, "Priced as independent legs, as the SharpStats slip does; real sportsbooks price same game parlays lower."],
    comparison: [], legs: [...side.pick.legs, ...total.pick.legs],
  };
}

export function slateGames(games: Array<OddsGame>, now = Date.now()): { date: string | null; games: Array<OddsGame> } {
  const upcoming = games.filter((game) => game.status === "pregame" && Date.parse(game.commenceTime) > now && Date.parse(game.commenceTime) - now < MAX_DAYS_AHEAD * 86_400_000)
    .sort((a, b) => a.commenceTime.localeCompare(b.commenceTime));
  if (!upcoming.length) { return { date: null, games: [] }; }
  // The first day (US Eastern) with a real slate: at least 3 games left, else whichever early day has most.
  const byDay = new Map<string, Array<OddsGame>>();
  for (const game of upcoming) {
    const day = rewardDay(new Date(game.commenceTime));
    byDay.set(day, [...(byDay.get(day) ?? []), game]);
  }
  const days = [...byDay.entries()];
  const chosen = days.find(([, list]) => list.length >= 3) ?? days.slice(0, 2).sort((a, b) => b[1].length - a[1].length)[0];
  return { date: chosen[0], games: chosen[1] };
}

async function buildLeague(league: League, options: { props: boolean; loadOdds: boolean }): Promise<LeagueGamesOfDay> {
  const now = new Date();
  const base = {
    league, label: LEAGUE_LABEL[league], inputs: MODEL_INPUTS[league], updatedAt: now.toISOString(),
    nextRefreshAt: new Date(now.getTime() + GOTD_REFRESH_MINUTES * 60_000).toISOString(),
    bestBets: { overall: null, underdog: null, total: null, prop: null, sgp: null }, gameOfDay: null, propNote: null,
  };
  let snapshot = await oddsSnapshot(league);
  // After a restart the board is empty until its next paced refresh. Opening Games of the Day loads it
  // the same way opening the Odds screen does (one featured-markets call, about 3 Odds API credits).
  if (!snapshot.games.length && options.loadOdds) {
    await getBoard(league, { limit: 1 }).catch(() => undefined);
    snapshot = await oddsSnapshot(league);
  }
  const slate = slateGames(snapshot.games, now.getTime());
  if (!slate.games.length) { return { ...base, status: "no_games", message: NO_PICKS_MESSAGE, slateDate: null, gamesEvaluated: 0, oddsSource: snapshot.source, oddsUpdatedAt: snapshot.fetchedAt }; }

  const yesterday = rewardDay(new Date(Date.parse(`${slate.date}T12:00:00Z`) - 86_400_000)).replaceAll('-', "");
  const [stats, injuries, played, ranks] = await Promise.all([
    getLeagueStats(league),
    getInjuryReport(league, {}).catch(() => null),
    league === "nfl" ? Promise.resolve([]) : cached(`gotd:yesterday:${league}:${yesterday}`, 60 * 60_000, () => fetchScoreboardForDate(league, yesterday)).then((r) => r.data).catch(() => []),
    league === "ncaab" ? teamRanks().catch(() => new Map()) : Promise.resolve(new Map()),
  ]);
  const injuryMap = new Map<string, { adjustment: number; players: Array<string> }>();
  for (const row of injuries?.injuries ?? []) {
    const entry = injuryMap.get(row.teamId) ?? { adjustment: 0, players: [] };
    entry.adjustment += row.impact.expectedRatingChange;
    if (row.impact.importance >= 40 && row.impact.statusWeight >= 0.5) { entry.players.push(row.name); }
    injuryMap.set(row.teamId, entry);
  }
  const rankMap = new Map<string, number>();
  for (const [teamId, value] of ranks as Map<string, Record<string, number>>) { const rank = value.net ?? value.ap; if (rank) { rankMap.set(teamId, rank); } }
  const context: TeamContext = {
    injuries: injuryMap,
    backToBack: new Set(played.flatMap((game) => game.status === "final" || game.status === "live" ? [game.home.id, game.away.id] : [])),
    ranks: rankMap,
  };

  const matched = slate.games.flatMap((game) => {
    const home = findTeam(stats.teams, game.homeTeam);
    const away = findTeam(stats.teams, game.awayTeam);
    if (!home || !away) { return []; }
    const homeInput = teamInput(home, "home", context, league);
    const awayInput = teamInput(away, "away", context, league);
    if (!homeInput || !awayInput) { return []; }
    const selections = snapshot.selections.filter((s) => s.gameId === game.id);
    return [{ game, home, away, homeInput, awayInput, selections, raw: projectGame(league, homeInput, awayInput) }];
  });
  // Fit the model's scale to this slate's market so only relative disagreements count as edges.
  const mainLine = (list: Array<Selection>, type: "spread" | "total", side?: string) => list.find((s) => s.category === "game" && s.period === "game" && s.type === type && s.point !== null && (!side || s.selection === side))?.point ?? null;
  const calibration = calibrateToMarket(league,
    matched.flatMap((m) => { const point = mainLine(m.selections, "spread", m.game.homeTeam); return point === null ? [] : [{ model: m.raw.margin, market: -point }]; }),
    matched.flatMap((m) => { const point = mainLine(m.selections, "total"); return point === null ? [] : [{ model: m.raw.total, market: point }]; }));
  const evals = matched.map((m) => evaluateGame(league, m.game, m.selections, m.home, m.away, m.homeInput, m.awayInput, Boolean(injuries), calibration));
  const common = { slateDate: slate.date, gamesEvaluated: evals.length, oddsSource: snapshot.source, oddsUpdatedAt: snapshot.fetchedAt };
  if (!evals.length) { return { ...base, ...common, status: "no_picks", message: NO_PICKS_MESSAGE }; }

  const all = evals.flatMap((e) => e.candidates.map((c) => ({ e, c })));
  const top = (filter: (c: Candidate) => boolean) => all.filter(({ c }) => filter(c) && qualifies(c.pick)).sort((a, b) => b.c.pick.score - a.c.pick.score)[0] ?? null;
  const withReasons = (found: { e: GameEval; c: Candidate } | null): BetPick | null => found ? { ...found.c.pick, reasons: reasonsFor(league, found.e, found.c.pick, context) } : null;

  // Game of the Day: the game with the strongest qualifying bet, nudged toward close games between good teams.
  const gameScore = (e: GameEval) => {
    const bestScore = Math.max(-5, ...e.candidates.filter((c) => qualifies(c.pick)).map((c) => c.pick.score));
    const params = LEAGUE_PARAMS[league];
    const closeness = 1 - Math.min(1, Math.abs(e.projection.margin) / params.marginSigma);
    const quality = Math.max(-1, Math.min(1, (e.projection.home.rating + e.projection.away.rating) / params.marginSigma));
    return bestScore + closeness * 2 + quality;
  };
  const featured = [...evals].sort((a, b) => gameScore(b) - gameScore(a))[0];
  const recommendedCandidate = featured.candidates.filter((c) => qualifies(c.pick)).sort((a, b) => b.pick.score - a.pick.score)[0] ?? null;
  const recommended = recommendedCandidate ? withReasons({ e: featured, c: recommendedCandidate }) : null;
  const spreadSel = featured.selections.find((s) => s.type === "spread" && s.category === "game" && s.period === "game" && s.point !== null && s.point < 0);
  const totalSel = featured.selections.find((s) => s.type === "total" && s.category === "game" && s.period === "game" && s.point !== null);
  const fav = featured.projection.margin >= 0 ? featured.game.homeTeam : featured.game.awayTeam;

  const attempt = { tried: false, error: null as string | null };
  if (options.props && providerMode() === "the-odds-api") {
    attempt.tried = true;
    const loaded = await getPlayerProps(league, { gameId: featured.game.id, research: false }).catch((error: unknown) => ({ status: { lastError: error instanceof Error ? error.message : "request failed" } }));
    attempt.error = loaded.status.lastError ?? null;
  }
  const propSnapshot = options.props ? await oddsSnapshot(league) : snapshot;
  const prop = await bestProp(league, new Set(slate.games.map((g) => g.id)), new Map(propSnapshot.games.map((g) => [g.id, g])), propSnapshot.selections, attempt);

  const bestBets = {
    overall: withReasons(top(() => true)),
    underdog: withReasons(top((c) => c.pick.kind === "moneyline" && c.pick.american >= 100)),
    total: withReasons(top((c) => c.pick.kind === "total")),
    prop: prop.pick,
    sgp: sgpFor(league, featured),
  };
  const anything = Object.values(bestBets).some(Boolean) || recommended;
  return {
    ...base, ...common,
    status: anything ? "ok" : "no_picks",
    message: anything ? null : NO_PICKS_MESSAGE,
    propNote: prop.note,
    bestBets,
    gameOfDay: {
      game: { id: featured.game.id, label: `${featured.game.awayTeam} @ ${featured.game.homeTeam}`, start: featured.game.commenceTime },
      home: teamSide(featured.home, featured.homeInput, "home", context, league, featured.projection),
      away: teamSide(featured.away, featured.awayInput, "away", context, league, featured.projection),
      currentLine: spreadSel?.point !== null && spreadSel ? `${nick(spreadSel.selection)} ${fmtPoint(spreadSel.point)}` : null,
      total: totalSel?.point ?? null,
      modelLine: `${nick(fav)} -${Math.abs(featured.projection.margin).toFixed(1)}`,
      modelTotal: featured.projection.total,
      homeWinProbability: featured.projection.homeWinProbability,
      recommended,
      reasons: recommended?.reasons ?? reasonsFor(league, featured, null, context),
    },
  };
}

const cache = new Map<League, { data: LeagueGamesOfDay; expiresAt: number }>();
const building = new Map<League, Promise<LeagueGamesOfDay>>();

/**
 * One league, cached for 15 minutes (2 minutes while that league's odds haven't loaded yet).
 * `refresh` rebuilds now and loads props for the Game of the Day. Failures aren't cached.
 */
export async function gamesOfDayFor(league: League, options: { refresh?: boolean; preview?: boolean } = {}): Promise<LeagueGamesOfDay> {
  const hit = cache.get(league);
  if (!options.refresh && hit && hit.expiresAt > Date.now()) { return hit.data; }
  // Previews (the dashboard widget) never spend Odds API credits: they reuse the last result, even an expired one.
  if (options.preview && hit) { return hit.data; }
  const pending = building.get(league);
  if (pending && !options.refresh) { return pending; }
  const task = (async () => {
    try {
      const data = await buildLeague(league, { props: Boolean(options.refresh), loadOdds: !options.preview });
      const ttl = data.oddsSource ? GOTD_REFRESH_MINUTES * 60_000 : 2 * 60_000;
      cache.set(league, { data: { ...data, nextRefreshAt: new Date(Date.now() + ttl).toISOString() }, expiresAt: Date.now() + ttl });
      return cache.get(league)!.data;
    } catch (error) {
      console.error(`Games of the Day failed for ${league}`, error);
      const now = new Date();
      return {
        league, label: LEAGUE_LABEL[league], status: "unavailable" as const, message: NO_PICKS_MESSAGE, slateDate: null, gamesEvaluated: 0, gameOfDay: null,
        bestBets: { overall: null, underdog: null, total: null, prop: null, sgp: null }, propNote: null, inputs: MODEL_INPUTS[league], oddsSource: null, oddsUpdatedAt: null,
        updatedAt: now.toISOString(), nextRefreshAt: new Date(now.getTime() + 60_000).toISOString(),
      };
    } finally {
      building.delete(league);
    }
  })();
  building.set(league, task);
  return task;
}

/** Test hook. */
export function clearGamesOfDayCache() { cache.clear(); building.clear(); }

export async function gamesOfDay(options: { refresh?: boolean; preview?: boolean } = {}) {
  const leagues = await Promise.all(GOTD_LEAGUES.map((league) => gamesOfDayFor(league, options)));
  return {
    leagues,
    refreshMinutes: GOTD_REFRESH_MINUTES,
    updatedAt: leagues.map((item) => item.updatedAt).sort().at(-1) ?? new Date().toISOString(),
    sportsbooks: getBooks().map((book) => ({ key: book.key, name: book.name, kind: book.kind, retired: book.retired ?? null })),
  };
}
