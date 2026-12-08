import type { Pool } from "pg";
import { americanToDecimal } from "../services/evCalculator.service";

/**
 * Performance Analytics agent: measures signals against the closing market, not against short-run
 * win/loss records. A +EV signal is "good" when the price still beats the fair price at close (closing
 * line value); a steam signal "followed through" when the side's fair probability kept rising to close.
 */

export interface EvSignalRow {
  sport: string;
  book: string;
  market: string;
  american: number;
  peakEv: number;
  /** No-vig fair probability when the signal opened. */
  openFair: number;
  /** Last pregame no-vig fair probability (null when the game has not started or was not tracked to close). */
  closeFair: number | null;
  durationSeconds: number;
}

export interface SteamSignalRow { sport: string; fairAtSignal: number | null; fairAtClose: number | null }

export interface Bucket { signals: number; closed: number; avgPeakEv: number | null; avgClosingEv: number | null; beatClosePct: number | null; avgDurationMinutes: number | null }

const mean = (values: Array<number>) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

/** EV of the signal's price measured against the closing fair probability: positive = beat the close. */
export function closingEv(row: Pick<EvSignalRow, "american" | "closeFair">): number | null {
  return row.closeFair === null ? null : row.closeFair * americanToDecimal(row.american) - 1;
}

export function bucket(rows: Array<EvSignalRow>): Bucket {
  const closed = rows.flatMap((row) => { const value = closingEv(row); return value === null ? [] : [value]; });
  return {
    signals: rows.length,
    closed: closed.length,
    avgPeakEv: mean(rows.map((row) => row.peakEv)),
    avgClosingEv: mean(closed),
    beatClosePct: closed.length ? closed.filter((value) => value > 0).length / closed.length : null,
    avgDurationMinutes: mean(rows.map((row) => row.durationSeconds / 60)),
  };
}

export const EV_BANDS: Array<{ label: string; min: number; max: number }> = [
  { label: "0.5–3%", min: 0.005, max: 0.03 },
  { label: "3–6%", min: 0.03, max: 0.06 },
  { label: "6–10%", min: 0.06, max: 0.1 },
  { label: "10%+", min: 0.1, max: Infinity },
];

export interface PerformanceReport {
  days: number;
  ev: { overall: Bucket; byLeague: Record<string, Bucket>; byBook: Record<string, Bucket>; byBand: Record<string, Bucket> };
  steam: { signals: number; closed: number; followThroughPct: number | null; avgFairMove: number | null; byLeague: Record<string, { signals: number; followThroughPct: number | null }> };
  /** Plain-language calibration findings (e.g. big-edge bands closing negative = stale lines, not value). */
  findings: Array<string>;
}

/** Groups rows by key and summarises each group. */
function summarise<T, U>(rows: Array<T>, key: (row: T) => string, fn: (group: Array<T>) => U): Record<string, U> {
  const groups = new Map<string, Array<T>>();
  for (const row of rows) { groups.set(key(row), [...(groups.get(key(row)) ?? []), row]); }
  return Object.fromEntries([...groups].map(([name, group]) => [name, fn(group)]));
}

interface ClosedSteam { sport: string; fairAtSignal: number; fairAtClose: number }

function closedSteam(rows: Array<SteamSignalRow>): Array<ClosedSteam> {
  return rows.flatMap((row) => row.fairAtSignal === null || row.fairAtClose === null ? [] : [{ sport: row.sport, fairAtSignal: row.fairAtSignal, fairAtClose: row.fairAtClose }]);
}

const toNumber = (value: string | null) => value === null ? null : Number(value);

export function buildReport(days: number, evRows: Array<EvSignalRow>, steamRows: Array<SteamSignalRow>): PerformanceReport {
  const byBand = Object.fromEntries(EV_BANDS.map((band) => [band.label, bucket(evRows.filter((row) => row.peakEv >= band.min && row.peakEv < band.max))]));
  const steamClosed = closedSteam(steamRows);
  const followed = (rows: Array<SteamSignalRow>) => {
    const closed = closedSteam(rows);
    return closed.length ? closed.filter((row) => row.fairAtClose > row.fairAtSignal).length / closed.length : null;
  };
  const findings: Array<string> = [];
  const overall = bucket(evRows);
  if (overall.closed < 30) { findings.push(`Only ${overall.closed} +EV signals have a closing price; treat every rate below as provisional.`); }
  for (const [label, band] of Object.entries(byBand)) {
    if (band.closed >= 20 && band.avgClosingEv !== null && band.avgClosingEv < 0) {
      findings.push(`EV band ${label}: average closing EV ${(band.avgClosingEv * 100).toFixed(2)}%. These edges do not survive to close; likely stale or slow lines. Consider tightening validation for this band.`);
    }
  }
  if (overall.avgPeakEv !== null && overall.avgClosingEv !== null && overall.avgClosingEv < overall.avgPeakEv / 3) {
    findings.push(`Estimated edges average ${(overall.avgPeakEv * 100).toFixed(2)}% but only ${(overall.avgClosingEv * 100).toFixed(2)}% at close: the EV estimate is optimistic (poorly calibrated).`);
  }
  const steamFollow = followed(steamRows);
  if (steamClosed.length >= 20 && steamFollow !== null && steamFollow < 0.5) {
    findings.push(`Steam follow-through ${(steamFollow * 100).toFixed(0)}%: fewer than half of steam sides kept moving to close. Consider raising ODDS_STEAM_MIN_BOOKS or ODDS_STEAM_MIN_CENTS.`);
  }
  return {
    days,
    ev: { overall, byLeague: summarise(evRows, (row) => row.sport, bucket), byBook: summarise(evRows, (row) => row.book, bucket), byBand },
    steam: {
      signals: steamRows.length,
      closed: steamClosed.length,
      followThroughPct: steamFollow,
      avgFairMove: mean(steamClosed.map((row) => row.fairAtClose - row.fairAtSignal)),
      byLeague: summarise(steamRows, (row) => row.sport, (rows) => ({ signals: rows.length, followThroughPct: followed(rows) })),
    },
    findings,
  };
}

/** Read-only queries over odds_ev_history, odds_alerts, odds_selection_history and odds_games. */
export async function loadReport(db: Pick<Pool, "query">, days: number): Promise<PerformanceReport> {
  const ev = await db.query<{ sport: string; book_key: string; market_key: string; price_american: number; peak_ev: string; fair_probability: string; open_fair: string | null; close_fair: string | null; duration: string }>(
    `SELECT h.sport, h.book_key, h.market_key, h.price_american, h.peak_ev::text, h.fair_probability::text,
            (SELECT s.fair_probability::text FROM odds_selection_history s WHERE s.side_id = h.side_id AND s.recorded_at <= h.first_seen_at ORDER BY s.recorded_at DESC LIMIT 1) AS open_fair,
            (SELECT s.fair_probability::text FROM odds_selection_history s WHERE s.side_id = h.side_id AND s.recorded_at <= g.commence_time ORDER BY s.recorded_at DESC LIMIT 1) AS close_fair,
            EXTRACT(EPOCH FROM (COALESCE(h.closed_at, h.last_seen_at) - h.first_seen_at))::text AS duration
     FROM odds_ev_history h LEFT JOIN odds_games g ON g.id = h.game_id
     WHERE h.first_seen_at > NOW() - make_interval(days => $1)
       AND (g.commence_time IS NULL OR h.first_seen_at < g.commence_time)`,
    [days],
  );
  const steam = await db.query<{ sport: string; at_signal: string | null; at_close: string | null }>(
    `SELECT a.sport,
            (SELECT s.fair_probability::text FROM odds_selection_history s WHERE s.side_id = a.side_id AND s.recorded_at <= a.created_at ORDER BY s.recorded_at DESC LIMIT 1) AS at_signal,
            (SELECT s.fair_probability::text FROM odds_selection_history s WHERE s.side_id = a.side_id AND s.recorded_at <= g.commence_time ORDER BY s.recorded_at DESC LIMIT 1) AS at_close
     FROM odds_alerts a LEFT JOIN odds_games g ON g.id = a.game_id
     WHERE a.alert_type = 'steam' AND a.created_at > NOW() - make_interval(days => $1) AND g.commence_time < NOW()`,
    [days],
  );
  return buildReport(
    days,
    ev.rows.map((row) => ({
      sport: row.sport, book: row.book_key, market: row.market_key, american: row.price_american, peakEv: Number(row.peak_ev),
      openFair: toNumber(row.open_fair) ?? Number(row.fair_probability), closeFair: toNumber(row.close_fair), durationSeconds: Number(row.duration),
    })),
    steam.rows.map((row) => ({ sport: row.sport, fairAtSignal: toNumber(row.at_signal), fairAtClose: toNumber(row.at_close) })),
  );
}

const pctText = (value: number | null, digits = 1) => value === null ? "n/a" : `${(value * 100).toFixed(digits)}%`;

export function formatReport(report: PerformanceReport): string {
  const row = (label: string, b: Bucket) => `    ${label.padEnd(14)} ${String(b.signals).padStart(5)} signals · ${String(b.closed).padStart(5)} closed · peak EV ${pctText(b.avgPeakEv, 2).padStart(7)} · closing EV ${pctText(b.avgClosingEv, 2).padStart(7)} · beat close ${pctText(b.beatClosePct, 0)}`;
  return [
    `Signal performance · last ${report.days} days (measured against the closing market, not win/loss)`,
    "  Positive EV",
    row("All", report.ev.overall),
    ...Object.entries(report.ev.byBand).map(([label, b]) => row(`EV ${label}`, b)),
    ...Object.entries(report.ev.byLeague).map(([label, b]) => row(label.toUpperCase(), b)),
    ...Object.entries(report.ev.byBook).sort((a, b) => b[1].signals - a[1].signals).slice(0, 10).map(([label, b]) => row(label, b)),
    "  Steam",
    `    ${report.steam.signals} signals · ${report.steam.closed} closed · follow-through ${pctText(report.steam.followThroughPct, 0)} · avg fair move ${pctText(report.steam.avgFairMove, 2)}`,
    ...Object.entries(report.steam.byLeague).map(([league, s]) => `    ${league.toUpperCase().padEnd(14)} ${s.signals} signals · follow-through ${pctText(s.followThroughPct, 0)}`),
    "  Findings",
    ...(report.findings.length ? report.findings.map((finding) => `    - ${finding}`) : ["    - None: signals look calibrated over this window."]),
  ].join("\n");
}
