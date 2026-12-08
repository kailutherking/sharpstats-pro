import { americanToDecimal, EV_TIERS, expectedValue } from "../evCalculator.service";
import type { BookPrice, Selection } from "../oddsAggregator.service";
import type { OddsGame } from "../oddsTypes";
import type { SteamAssessment } from "./steamClassifier";

/**
 * The gate every Steam and Positive EV badge passes before it reaches a user. Each check is recorded
 * with a plain-language detail so the badge can explain itself and the Signal Validation agent can
 * audit rejections. A badge is shown only when every check passes.
 */

export interface CheckResult { check: string; pass: boolean; detail: string }

export interface SignalValidation {
  kind: "ev" | "steam";
  valid: boolean;
  checks: Array<CheckResult>;
  rejectedBy: Array<string>;
  checkedAt: string;
}

export interface ValidationConfig {
  /** How long since SharpStats last saw the price from its provider. */
  maxSeenAgeSeconds: number;
  /** How long since the sportsbook itself last updated the price (when the provider reports it). */
  maxBookAgeSeconds: number;
  /** Minutes after the listed start time a game may still show "pregame" before its status is treated as stale. */
  startGraceMinutes: number;
  /** Edges above this are almost always a stale or mismatched line, not value. */
  maxPlausibleEv: number;
  /** Books needed for a consensus fair price when no sharp reference hangs the line. */
  minFairBooks: number;
}

/** Reads a numeric setting; each call reads its variable from process.env by name so the docs checker can see it. */
const envNumber = (value: string | undefined, fallback: number) => Number(value ?? fallback) || fallback;

export const VALIDATION_CONFIG: ValidationConfig = {
  maxSeenAgeSeconds: envNumber(process.env.SIGNAL_MAX_SEEN_AGE_SECONDS, 900),
  maxBookAgeSeconds: envNumber(process.env.SIGNAL_MAX_BOOK_AGE_SECONDS, 3600),
  startGraceMinutes: envNumber(process.env.SIGNAL_START_GRACE_MINUTES, 10),
  maxPlausibleEv: envNumber(process.env.SIGNAL_MAX_PLAUSIBLE_EV, 0.25),
  minFairBooks: Math.max(2, envNumber(process.env.SIGNAL_MIN_FAIR_BOOKS, 2)),
};

const OVER_UNDER = /^(over|under)$/i;
const YES_NO = /^(yes|no)$/i;

function result(kind: SignalValidation["kind"], checks: Array<CheckResult>, now: number): SignalValidation {
  const rejectedBy = checks.flatMap((check) => check.pass ? [] : [check.check]);
  return { kind, valid: rejectedBy.length === 0, checks, rejectedBy, checkedAt: new Date(now).toISOString() };
}

const ageSeconds = (iso: string | null, now: number) => iso ? Math.max(0, (now - Date.parse(iso)) / 1000) : null;

function eventTiming(game: OddsGame | undefined, now: number, config: ValidationConfig, pregameOnly: boolean): CheckResult {
  if (!game) { return { check: "event_timing", pass: false, detail: "Event not found on the board" }; }
  if (game.status === "final") { return { check: "event_timing", pass: false, detail: "Event is final" }; }
  if (game.status === "live") {
    return pregameOnly
      ? { check: "event_timing", pass: false, detail: "Event is in play; steam describes pregame markets" }
      : { check: "event_timing", pass: true, detail: "Event is in play (prices update at different speeds; confidence is reduced)" };
  }
  const start = Date.parse(game.commenceTime);
  if (Number.isFinite(start) && now > start + config.startGraceMinutes * 60_000) {
    return { check: "event_timing", pass: false, detail: `Listed start ${game.commenceTime} has passed but status is still pregame (stale status)` };
  }
  return { check: "event_timing", pass: true, detail: `Pregame, starts ${game.commenceTime}` };
}

function playerIdentity(selection: Selection): CheckResult {
  if (selection.category !== "prop") { return { check: "player_identity", pass: true, detail: "Not a player market" }; }
  const ok = selection.participant.trim().length > 1 && selection.participant !== selection.selection;
  return { check: "player_identity", pass: ok, detail: ok ? `Player: ${selection.participant}` : "Prop has no identifiable player" };
}

function selectionDirection(selection: Selection, game: OddsGame | undefined): CheckResult {
  const check = "selection_direction";
  switch (selection.type) {
    case "total":
    case "team_total":
    case "prop_ou":
      return OVER_UNDER.test(selection.selection)
        ? { check, pass: true, detail: `${selection.selection} ${selection.point ?? ""}`.trim() }
        : { check, pass: false, detail: `Expected Over/Under, got "${selection.selection}"` };
    case "prop_yes":
      return YES_NO.test(selection.selection) || selection.participant
        ? { check, pass: true, detail: selection.selection }
        : { check, pass: false, detail: `Expected Yes/No, got "${selection.selection}"` };
    case "moneyline":
    case "spread":
      if (!game) { return { check, pass: true, detail: selection.selection }; }
      return [game.homeTeam, game.awayTeam].includes(selection.selection) || selection.selection.toLowerCase() === "draw"
        ? { check, pass: true, detail: selection.selection }
        : { check, pass: false, detail: `"${selection.selection}" is not a team in ${game.awayTeam} @ ${game.homeTeam}` };
    default:
      return { check, pass: true, detail: selection.selection };
  }
}

function oddsFormat(price: Pick<BookPrice, "american" | "decimal">): CheckResult {
  const { american, decimal } = price;
  const validAmerican = Number.isInteger(american) && Math.abs(american) >= 100;
  const matches = validAmerican && Math.abs(americanToDecimal(american) - decimal) < 0.01;
  return {
    check: "odds_format",
    pass: matches,
    detail: matches ? `${american > 0 ? "+" : ""}${american} = ${decimal.toFixed(3)} decimal` : `American ${american} and decimal ${decimal} do not agree`,
  };
}

/** The best price must be at the selection's own line: Over 15.5 is never compared with Over 17.5. */
function lineConsistency(selection: Selection, price: BookPrice): CheckResult {
  const ok = price.atLine && price.point === selection.point;
  return {
    check: "line_consistency",
    pass: ok,
    detail: ok
      ? selection.point === null ? "No line (price only)" : `Book and fair price both at ${selection.point}`
      : `Book line ${price.point ?? "none"} differs from the market line ${selection.point ?? "none"}`,
  };
}

function freshness(price: Pick<BookPrice, "observedAt" | "bookUpdatedAt">, now: number, config: ValidationConfig): CheckResult {
  const seen = ageSeconds(price.observedAt, now);
  const book = ageSeconds(price.bookUpdatedAt, now);
  if (seen === null || seen > config.maxSeenAgeSeconds) {
    return { check: "freshness", pass: false, detail: `Price last seen ${seen === null ? "never" : `${Math.round(seen / 60)} min ago`} (limit ${Math.round(config.maxSeenAgeSeconds / 60)} min)` };
  }
  if (book !== null && book > config.maxBookAgeSeconds) {
    return { check: "freshness", pass: false, detail: `Sportsbook last updated this price ${Math.round(book / 60)} min ago (limit ${Math.round(config.maxBookAgeSeconds / 60)} min)` };
  }
  return { check: "freshness", pass: true, detail: `Seen ${Math.round(seen)}s ago${book === null ? "" : `, book updated ${Math.round(book / 60)} min ago`}` };
}

/** Validates the Positive EV badge for a selection's best price. */
export function validatePositiveEv(selection: Selection, game: OddsGame | undefined, now = Date.now(), config = VALIDATION_CONFIG): SignalValidation {
  const top = selection.best;
  const best = top ? selection.books.find((price) => price.book === top.book && price.decimal === top.decimal) ?? null : null;
  if (!best || selection.ev === null) {
    return result("ev", [{ check: "market_available", pass: false, detail: "No comparable priced book at the market line" }], now);
  }

  const checks: Array<CheckResult> = [
    { check: "market_available", pass: true, detail: `Best price ${best.american > 0 ? "+" : ""}${best.american} at ${best.book}` },
    best.priced
      ? { check: "sportsbook_source", pass: true, detail: `${best.book} is a bettable sportsbook` }
      : { check: "sportsbook_source", pass: false, detail: `${best.book} is a reference or DFS source, not a bettable price` },
    lineConsistency(selection, best), oddsFormat(best), freshness(best, now, config), eventTiming(game, now, config, false), playerIdentity(selection), selectionDirection(selection, game),
  ];

  const fair = selection.fair;
  if (fair === null || !(fair.probability > 0.01 && fair.probability < 0.99)) {
    return result("ev", [...checks, { check: "probability", pass: false, detail: "No usable fair probability" }], now);
  }
  const sourceOk = fair.source === "sharp" || fair.books >= config.minFairBooks;

  // EV = P(win) × net profit − P(lose) × stake, per 1 unit staked. Algebraically equal to p·decimal − 1.
  const p = fair.probability;
  const byFormula = p * (best.decimal - 1) - (1 - p) * 1;
  const reported = expectedValue(p, best.decimal);
  const mathOk = Math.abs(byFormula - reported) < 1e-9 && Math.abs(reported - selection.ev) < 1e-9;
  const evText = `${(byFormula * 100).toFixed(2)}%`;
  return result("ev", [
    ...checks,
    { check: "probability", pass: true, detail: `Fair win probability ${(p * 100).toFixed(1)}% vs ${(best.implied * 100).toFixed(1)}% implied by the price` },
    { check: "fair_source", pass: sourceOk, detail: sourceOk ? fair.sourceLabel : `Only ${fair.books} book(s) in the consensus (needs ${config.minFairBooks}); fair price unreliable` },
    { check: "ev_math", pass: mathOk, detail: `${(p * 100).toFixed(1)}% × ${(best.decimal - 1).toFixed(3)} − ${((1 - p) * 100).toFixed(1)}% × 1 = ${evText}` },
    byFormula >= EV_TIERS.positive
      ? { check: "ev_threshold", pass: true, detail: `EV ${evText} ≥ ${(EV_TIERS.positive * 100).toFixed(1)}%` }
      : { check: "ev_threshold", pass: false, detail: `EV ${evText} is below the ${(EV_TIERS.positive * 100).toFixed(1)}% minimum` },
    byFormula <= config.maxPlausibleEv
      ? { check: "plausibility", pass: true, detail: "Edge within the plausible range" }
      : { check: "plausibility", pass: false, detail: `EV ${(byFormula * 100).toFixed(1)}% exceeds ${(config.maxPlausibleEv * 100).toFixed(0)}%: almost always a stale or mismatched line` },
  ], now);
}

/** Validates the Steam badge: the classifier must call it steam and the evidence must be pregame, fresh and at one line. */
export function validateSteam(selection: Selection, assessment: SteamAssessment | undefined, game: OddsGame | undefined, now = Date.now(), config = VALIDATION_CONFIG): SignalValidation {
  if (!assessment || assessment.status === "none") {
    return result("steam", [{ check: "steam_evidence", pass: false, detail: "No recent moves on this side" }], now);
  }
  const lastMove = assessment.lastMoveAt ? (now - Date.parse(assessment.lastMoveAt)) / 1000 : null;
  const fresh = lastMove !== null && lastMove <= assessment.windowMinutes * 60;
  const dominant = assessment.moves.filter((move) => assessment.books.includes(move.book));
  const lines = [...new Set(dominant.map((move) => move.toPoint))];
  const onlyLine = lines.at(0) ?? null;
  const formats = dominant.every((move) => Number.isInteger(move.toAmerican) && Math.abs(move.toAmerican) >= 100 && Number.isInteger(move.fromAmerican) && Math.abs(move.fromAmerican) >= 100);
  return result("steam", [
    { check: "steam_evidence", pass: assessment.badge, detail: assessment.reasons.join("; ") || assessment.status },
    eventTiming(game, now, config, true), playerIdentity(selection), selectionDirection(selection, game),
    { check: "freshness", pass: fresh, detail: lastMove === null ? "No move time" : `Last move ${Math.round(lastMove / 60)} min ago (window ${assessment.windowMinutes} min)` },
    lines.length <= 1
      ? { check: "line_consistency", pass: true, detail: onlyLine === null ? "Price-only moves" : `All moving books at ${onlyLine}` }
      : { check: "line_consistency", pass: false, detail: `Moving books are at different lines (${lines.join(", ")}); not the same market` },
    { check: "odds_format", pass: formats, detail: formats ? "All prices valid American odds" : "A move has an invalid American price" },
  ], now);
}

/** Flags any selection id that appears more than once on a board (the second and later copies are duplicates). */
export function duplicateIds(selections: Array<Pick<Selection, "id">>): Set<string> {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const selection of selections) {
    if (seen.has(selection.id)) { duplicates.add(selection.id); }
    seen.add(selection.id);
  }
  return duplicates;
}
