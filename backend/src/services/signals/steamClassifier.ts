/**
 * Steam classification. A price move is a fact; "steam" is a claim about why it moved. This module keeps
 * the two apart: it grades the evidence behind a side's recent moves and only marks `badge: true` when
 * several books moved the same way, far enough, inside the window, with no injury news and no sign the
 * books were simply re-pricing the whole game.
 */

export type SteamStatus =
  /** Enough independent books moved the same way, far enough, inside the window. Badge shown. */
  | "steam"
  /** Same-direction moves at 2+ books, but below the book or size threshold. */
  | "possible_steam"
  /** The moving books re-priced most of this game's markets at once: a market-wide adjustment. */
  | "market_adjustment"
  /** Injury news for this team or player landed inside the window; the market is reacting to news. */
  | "injury_related"
  /** One book moved; the price change is confirmed but says nothing about the wider market. */
  | "price_move"
  /** Books moved in conflicting directions; nothing can be concluded. */
  | "unverified"
  | "none";

export interface SteamConfig {
  windowMs: number;
  minBooks: number;
  /** Minimum median move, in cents of American odds, for game markets. */
  minCents: number;
  /** Props are thinner and noisier, so they need a larger move. */
  minPropCents: number;
  /** A book that moved this many distinct markets of the same game in the window is re-pricing the game. */
  marketWideMarkets: number;
}

/** Reads a numeric setting; each call reads its variable from process.env by name so the docs checker can see it. */
const envNumber = (value: string | undefined, fallback: number, min: number) => Math.max(min, Number(value ?? fallback) || fallback);

export const STEAM_CONFIG: SteamConfig = {
  windowMs: envNumber(process.env.ODDS_STEAM_WINDOW_MINUTES, 10, 1) * 60_000,
  minBooks: envNumber(process.env.ODDS_STEAM_MIN_BOOKS, 3, 2),
  minCents: envNumber(process.env.ODDS_STEAM_MIN_CENTS, 10, 1),
  minPropCents: envNumber(process.env.ODDS_STEAM_MIN_PROP_CENTS, 15, 1),
  marketWideMarkets: envNumber(process.env.ODDS_STEAM_MARKET_WIDE, 4, 2),
};

/** The subset of a recorded move the classifier needs (lineMovement.MoveEvent satisfies it). */
export interface MoveLike {
  sideId: string;
  gameId: string;
  market: string;
  book: string;
  participant: string;
  fromAmerican: number;
  toAmerican: number;
  fromPoint: number | null;
  toPoint: number | null;
  probabilityDelta: number;
  direction: 1 | -1;
  at: number;
  /** Time since the price was previously observed. A move is only timed to within this gap. */
  observedGapMs?: number;
}

/** Net movement at one book across the window. */
export interface SteamMove {
  book: string;
  fromAmerican: number;
  toAmerican: number;
  fromPoint: number | null;
  toPoint: number | null;
  cents: number;
  probabilityDelta: number;
  direction: 1 | -1;
  firstAt: string;
  lastAt: string;
  /** Longest gap between observations behind this move, in minutes (null when unknown). */
  observedGapMinutes: number | null;
}

export interface SteamAssessment {
  status: SteamStatus;
  /** True only for status "steam": the evidence is sufficient to show a Steam badge. */
  badge: boolean;
  /** +1 = the market moved toward this side, -1 = away from it. */
  direction: 1 | -1 | null;
  books: Array<string>;
  opposingBooks: Array<string>;
  medianCents: number | null;
  windowMinutes: number;
  firstMoveAt: string | null;
  lastMoveAt: string | null;
  moves: Array<SteamMove>;
  reasons: Array<string>;
}

/**
 * Distance between two American prices in "cents", treating -100 and +100 as the same point:
 * -110 → -145 is 35 cents, -105 → +105 is 10 cents.
 */
function centsScale(american: number): number {
  return american < 0 ? american + 100 : american - 100;
}

export function centsBetween(from: number, to: number): number {
  return Math.abs(centsScale(to) - centsScale(from));
}

function median(values: Array<number>): number | null {
  if (!values.length) { return null; }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted.at(middle) ?? 0;
  return sorted.length % 2 ? upper : ((sorted.at(middle - 1) ?? upper) + upper) / 2;
}

interface NetMoves { net: Array<SteamMove>; conflicted: Array<string> }

/** Collapses each book's moves into one net move; books whose moves disagree with each other are dropped as conflicted. */
function netByBook(moves: Array<MoveLike>): NetMoves {
  const byBook = new Map<string, Array<MoveLike>>();
  for (const move of moves) { byBook.set(move.book, [...(byBook.get(move.book) ?? []), move]); }
  const net: Array<SteamMove> = [];
  const conflicted: Array<string> = [];
  for (const [book, list] of byBook) {
    list.sort((a, b) => a.at - b.at);
    if (new Set(list.map((move) => move.direction)).size > 1) { conflicted.push(book); continue; }
    const [first] = list;
    const last = list.at(-1) ?? first;
    const gaps = list.map((move) => move.observedGapMs ?? Number.POSITIVE_INFINITY);
    const gap = Math.max(...gaps);
    net.push({
      book,
      fromAmerican: first.fromAmerican,
      toAmerican: last.toAmerican,
      fromPoint: first.fromPoint,
      toPoint: last.toPoint,
      cents: centsBetween(first.fromAmerican, last.toAmerican),
      probabilityDelta: list.reduce((sum, move) => sum + move.probabilityDelta, 0),
      direction: first.direction,
      firstAt: new Date(first.at).toISOString(),
      lastAt: new Date(last.at).toISOString(),
      observedGapMinutes: Number.isFinite(gap) ? Math.round(gap / 60_000) : null,
    });
  }
  return { net, conflicted };
}

export interface ClassifyInput {
  /** This side's moves (any age; the window is applied here). */
  moves: Array<MoveLike>;
  /** Every move in the same game, used to spot game-wide re-pricing. */
  gameMoves: Array<MoveLike>;
  isProp: boolean;
  /** True when injury news for this team or player landed inside the window. */
  injuryNews: boolean;
  now: number;
  config?: SteamConfig;
}

export function classifySteam(input: ClassifyInput): SteamAssessment {
  const config = input.config ?? STEAM_CONFIG;
  const inWindow = (move: MoveLike) => input.now - move.at <= config.windowMs && move.at <= input.now;
  const moves = input.moves.filter(inWindow);
  const windowMinutes = Math.round(config.windowMs / 60_000);
  const empty: SteamAssessment = {
    status: "none", badge: false, direction: null, books: [], opposingBooks: [], medianCents: null, windowMinutes,
    firstMoveAt: null, lastMoveAt: null, moves: [], reasons: [],
  };
  if (!moves.length) { return empty; }

  const { net, conflicted } = netByBook(moves);
  const up = net.filter((move) => move.direction > 0);
  const down = net.filter((move) => move.direction < 0);
  const dominant = up.length >= down.length ? up : down;
  const opposing = dominant === up ? down : up;
  const direction = dominant.length ? dominant[0].direction : null;
  const medianCents = median(dominant.map((move) => move.cents));
  const pointMoved = dominant.some((move) => move.fromPoint !== null && move.toPoint !== null && move.fromPoint !== move.toPoint);
  const threshold = input.isProp ? config.minPropCents : config.minCents;
  const times = moves.map((move) => move.at);
  const base: SteamAssessment = {
    ...empty,
    direction,
    books: dominant.map((move) => move.book).sort(),
    opposingBooks: [...opposing.map((move) => move.book), ...conflicted].sort(),
    medianCents,
    firstMoveAt: new Date(Math.min(...times)).toISOString(),
    lastMoveAt: new Date(Math.max(...times)).toISOString(),
    moves: [...dominant, ...opposing].sort((a, b) => a.firstAt.localeCompare(b.firstAt)),
  };
  const reasons: Array<string> = [];
  const describe = `${dominant.length} book${dominant.length === 1 ? "" : "s"} moved ${direction === 1 ? "toward" : "away from"} this side in ${windowMinutes} min`;

  if (!dominant.length) {
    return { ...base, status: "unverified", reasons: ["Books moved in conflicting directions; no consistent market move"] };
  }
  const consistent = opposing.length + conflicted.length <= Math.floor(dominant.length / 3);
  const bigEnough = pointMoved || (medianCents !== null && medianCents >= threshold);

  if (dominant.length >= config.minBooks && consistent && bigEnough) {
    reasons.push(describe, pointMoved ? "Line (points) moved" : `Median move ${medianCents} cents (threshold ${threshold})`);
    // A move seen between two snapshots taken longer apart than the window cannot be said to have
    // happened within the window: under credit pacing, refreshes can be hours apart.
    const untimed = dominant.filter((move) => move.observedGapMinutes === null || move.observedGapMinutes * 60_000 > config.windowMs);
    if (untimed.length) {
      const widest = Math.max(...untimed.map((move) => move.observedGapMinutes ?? Number.POSITIVE_INFINITY));
      return {
        ...base, status: "unverified",
        reasons: [...reasons, `Prices were compared across snapshots ${Number.isFinite(widest) ? `up to ${widest} min` : "an unknown time"} apart, so the move cannot be placed inside the ${windowMinutes}-minute window`],
      };
    }
    if (input.injuryNews) {
      return { ...base, status: "injury_related", reasons: [...reasons, "Injury news landed inside the window: the market is reacting to news, not necessarily to sharp money"] };
    }
    const gameWide = dominant.filter((move) => {
      const markets = new Set(input.gameMoves.filter((other) => other.book === move.book && inWindow(other)).map((other) => `${other.market}|${other.participant}`));
      return markets.size >= config.marketWideMarkets;
    });
    if (gameWide.length * 2 > dominant.length) {
      return { ...base, status: "market_adjustment", reasons: [...reasons, `The moving books re-priced ${config.marketWideMarkets}+ markets of this game at once: a market-wide adjustment`] };
    }
    return { ...base, status: "steam", badge: true, reasons };
  }
  if (dominant.length >= 2) {
    if (!consistent) { reasons.push(`${opposing.length + conflicted.length} book(s) moved the other way`); }
    if (dominant.length < config.minBooks) { reasons.push(`Needs ${config.minBooks} books, saw ${dominant.length}`); }
    if (!bigEnough) { reasons.push(`Median move ${medianCents} cents is below the ${threshold}-cent threshold`); }
    return { ...base, status: "possible_steam", reasons: [describe, ...reasons] };
  }
  if (opposing.length || conflicted.length) {
    return { ...base, status: "unverified", reasons: ["Books moved in conflicting directions; no consistent market move"] };
  }
  return { ...base, status: "price_move", reasons: [`Confirmed price change at ${dominant[0].book} only (${dominant[0].cents} cents)`] };
}
