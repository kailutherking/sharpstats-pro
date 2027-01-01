import { pool } from "../../db/pool";
import { round2 } from "../simGrading";

export interface PerformanceLine {
  /** Settled wins, losses and pushes: the sample behind the other numbers. */
  sample: number; wins: number; losses: number; pushes: number; voids: number; pending: number; units: number; risked: number;
  roi: number | null; winRate: number | null; avgClvPct: number | null; clvSample: number;
}
export interface VerifiedPerformance { all: PerformanceLine; free: PerformanceLine; premium: PerformanceLine; selfReported: { wins: number; losses: number; pushes: number } }

interface Row { access: "free" | "premium"; wins: string; losses: string; pushes: string; voids: string; pending: string; units: string; risked: string; clv_sum: string | null; clv_count: string }

/** Decimal odds from American, in SQL. */
const decimalOf = (column: string) => `(CASE WHEN ${column} > 0 THEN 1 + ${column} / 100.0 ELSE 1 + 100.0 / -${column} END)`;

function line(rows: Array<Row>): PerformanceLine {
  const sum = (pick: (row: Row) => string | null) => rows.reduce((total, row) => total + Number(pick(row) ?? 0), 0);
  const wins = sum((row) => row.wins);
  const losses = sum((row) => row.losses);
  const pushes = sum((row) => row.pushes);
  const units = sum((row) => row.units);
  const risked = sum((row) => row.risked);
  const clvSample = sum((row) => row.clv_count);
  return {
    sample: wins + losses + pushes, wins, losses, pushes, voids: sum((row) => row.voids), pending: sum((row) => row.pending), units: round2(units), risked: round2(risked),
    roi: risked > 0 ? Math.round(units / risked * 10_000) / 10_000 : null,
    winRate: wins + losses > 0 ? Math.round(wins / (wins + losses) * 10_000) / 10_000 : null,
    avgClvPct: clvSample ? round2(sum((row) => row.clv_sum) / clvSample) : null, clvSample,
  };
}

/**
 * Verified means published before the start and graded from a final score. Hidden picks count, because hiding
 * a loss doesn't undo it. Private notes and self-reported picks don't.
 */
export async function verifiedPerformance(userId: number): Promise<VerifiedPerformance> {
  const [verified, reported] = await Promise.all([
    pool.query<Row>(
      `SELECT p.access, COUNT(*) FILTER (WHERE p.result='win' AND p.auto_graded) AS wins, COUNT(*) FILTER (WHERE p.result='loss' AND p.auto_graded) AS losses,
         COUNT(*) FILTER (WHERE p.result='push' AND p.auto_graded) AS pushes, COUNT(*) FILTER (WHERE p.result='void') AS voids, COUNT(*) FILTER (WHERE p.result='pending') AS pending,
         COALESCE(SUM(p.result_units) FILTER (WHERE p.auto_graded), 0) AS units,
         COALESCE(SUM(p.units) FILTER (WHERE p.auto_graded AND p.result IN ('win','loss')), 0) AS risked,
         SUM((${decimalOf("d.odds_american")} / ${decimalOf("d.closing_american")} - 1) * 100) FILTER (WHERE d.closing_american IS NOT NULL AND p.auto_graded) AS clv_sum,
         COUNT(d.closing_american) FILTER (WHERE p.auto_graded) AS clv_count
       FROM posts p LEFT JOIN pick_details d ON d.post_id=p.id
       WHERE p.user_id=$1 AND p.kind='pick' AND p.locked AND NOT p.self_reported AND p.visibility <> 'private' GROUP BY p.access`, [userId]),
    pool.query<{ wins: string; losses: string; pushes: string }>(
      `SELECT COUNT(*) FILTER (WHERE result='win') AS wins, COUNT(*) FILTER (WHERE result='loss') AS losses, COUNT(*) FILTER (WHERE result='push') AS pushes
       FROM posts WHERE user_id=$1 AND kind='pick' AND self_reported AND visibility <> 'private' AND removed_at IS NULL`, [userId]),
  ]);
  const r = reported.rows[0];
  return {
    all: line(verified.rows), free: line(verified.rows.filter((row) => row.access === "free")), premium: line(verified.rows.filter((row) => row.access === "premium")),
    selfReported: { wins: Number(r?.wins ?? 0), losses: Number(r?.losses ?? 0), pushes: Number(r?.pushes ?? 0) },
  };
}
