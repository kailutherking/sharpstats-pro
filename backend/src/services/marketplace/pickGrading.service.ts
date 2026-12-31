import { pool } from "../../db/pool";
import { closingPrice, gradeLeg, GRADING_MINUTES } from "../simBetting.service";
import type { GradeInput } from "../simBetting.service";
import type { LegGrade } from "../simGrading";
import { evaluateUser } from "../social/gamification.service";
import { notify } from "../social/notification.service";
import { resultUnits } from "../social/pick.service";

const RESULT = { won: "win", lost: "loss", push: "push", void: "void" } as const;
const WORD = { win: "won", loss: "lost", push: "pushed", void: "was voided" } as const;
type OpenPick = Omit<GradeInput, "commence_time"> & { id: string; user_id: number; odds: string; units: string; event: string; label: string; access: string; commence_time: Date; line_id: string | null; closing_american: number | null };

/** Published picks without a linked bet. Bet-backed picks settle with their bet (onBetSettled). */
async function openPicks(): Promise<Array<OpenPick>> {
  const result = await pool.query<OpenPick>(
    `SELECT p.id, p.user_id, p.odds, p.units, p.event, p.selection AS label, p.access, p.event_start AS commence_time, p.market_key,
       d.sport, d.home_team, d.away_team, d.espn_event_id, d.market_type, d.period, d.selection, d.participant, d.point, d.line_id, d.closing_american
     FROM posts p JOIN pick_details d ON d.post_id=p.id
     WHERE p.kind='pick' AND p.result='pending' AND p.locked AND NOT p.self_reported AND p.bet_id IS NULL AND p.event_start <= NOW() ORDER BY p.event_start LIMIT 1000`);
  return result.rows;
}

async function settle(pick: OpenPick, grade: LegGrade & { espnEventId: string }): Promise<boolean> {
  const result = RESULT[grade.status];
  const source = `Final score · ${grade.note} · game ${grade.espnEventId}`.slice(0, 200);
  const updated = await pool.query("UPDATE posts SET result=$2, result_units=$3, auto_graded=TRUE, settled_at=NOW(), settlement_source=$4 WHERE id=$1 AND result='pending'",
    [pick.id, result, resultUnits(result, Number(pick.odds), Number(pick.units)), source]);
  if (!updated.rowCount) { return false; }
  await pool.query("UPDATE pick_details SET espn_event_id=$2, result_value=$3 WHERE post_id=$1", [pick.id, grade.espnEventId, grade.value]);
  const link = { page: "Community", postId: Number(pick.id) };
  const saved = await pool.query<{ user_id: number }>("SELECT user_id FROM saved_posts WHERE post_id=$1 AND user_id<>$2", [pick.id, pick.user_id]);
  await notify([
    { userId: pick.user_id, type: "pick_settled", title: `Your pick ${WORD[result]}: ${pick.label}`, body: pick.event, link, dedupeKey: `settled:${pick.id}` },
    // Savers may have lost access since, so a premium pick isn't described.
    ...saved.rows.map((row) => ({ userId: row.user_id, type: "pick_settled" as const, title: `A pick you saved ${WORD[result]}`, body: pick.access === "premium" ? "" : `${pick.label} · ${pick.event}`, link, dedupeKey: `settled:${pick.id}` })),
  ]);
  void evaluateUser(pick.user_id);
  return true;
}

export async function gradePublishedPicks(): Promise<number> {
  let settled = 0;
  for (const pick of await openPicks()) {
    try {
      if (pick.line_id && pick.closing_american === null) {
        const closing = await closingPrice({ line_id: pick.line_id, commence_time: pick.commence_time });
        if (closing !== null) { await pool.query("UPDATE pick_details SET closing_american=$2 WHERE post_id=$1", [pick.id, closing]); }
      }
      const grade = await gradeLeg(pick);
      if (grade && await settle(pick, grade)) { settled += 1; }
    } catch (error) { console.warn("Could not grade pick", pick.id, error instanceof Error ? error.message : error); }
  }
  return settled;
}

export function startPickGrading(): () => void {
  if (process.env.SIM_AUTO_GRADING === "false") { return () => undefined; }
  let running = false;
  const run = async () => {
    if (running) { return; }
    running = true;
    try { await gradePublishedPicks(); }
    catch (error) { console.warn("Pick grading failed", error instanceof Error ? error.message : error); }
    finally { running = false; }
  };
  const initial = setTimeout(() => void run(), 30_000);
  const interval = setInterval(() => void run(), GRADING_MINUTES * 60_000);
  initial.unref();
  interval.unref();
  return () => { clearTimeout(initial); clearInterval(interval); };
}
