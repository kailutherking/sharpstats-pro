import { Router } from "express";
import { asyncHandler } from "../middleware/asyncHandler";
import { pool } from "../db/pool";
import { profileUser, requireProfile } from "../middleware/profile";
import { bestGroup, currentStreak, longestWinStreak } from '../services/analyticsMetrics';
import type { GroupRow, SettledResult } from '../services/analyticsMetrics';
import { bankrollOverview } from "../services/simBetting.service";
import type { ProfileRequest } from "../types";

const router = Router();
router.use(asyncHandler(requireProfile));

router.get("/summary", asyncHandler(async (req: ProfileRequest, res, next) => {
  try {
    const result = await pool.query<{
      daily_pl: string; weekly_pl: string; monthly_pl: string; total_pl: string;
      settled_stake: string; wins: string; decisions: string; active_bets: string;
      average_odds: string; clv_pct: string; risk_exposure: string;
    }>(
      `SELECT
        COALESCE(SUM(profit_loss) FILTER (WHERE bet_date::date = CURRENT_DATE),0) AS daily_pl,
        COALESCE(SUM(profit_loss) FILTER (WHERE bet_date >= date_trunc('week', CURRENT_DATE)),0) AS weekly_pl,
        COALESCE(SUM(profit_loss) FILTER (WHERE bet_date >= date_trunc('month', CURRENT_DATE)),0) AS monthly_pl,
        COALESCE(SUM(profit_loss),0) AS total_pl,
        COALESCE(SUM(stake) FILTER (WHERE result != 'pending'),0) AS settled_stake,
        COALESCE(COUNT(*) FILTER (WHERE result = 'win'),0) AS wins,
        COALESCE(COUNT(*) FILTER (WHERE result IN ('win','loss')),0) AS decisions,
        COALESCE(COUNT(*) FILTER (WHERE result = 'pending'),0) AS active_bets,
        COALESCE(AVG(odds),0) AS average_odds,
        COALESCE(AVG((odds / closing_odds - 1) * 100) FILTER (WHERE closing_odds IS NOT NULL),0) AS clv_pct,
        COALESCE(SUM(stake) FILTER (WHERE result = 'pending'),0) AS risk_exposure
       FROM counted_bets WHERE user_id = $1`,
      [profileUser(req).id],
    );
    const userId = profileUser(req).id;
    // Ensures the bankroll row exists (new accounts start at $500) before reading it.
    const overview = await bankrollOverview(userId);
    const [bankroll, settled, extremes, groups, rewards] = await Promise.all([
      pool.query<{ starting_bankroll: string; current_bankroll: string; unit_size: string }>("SELECT starting_bankroll, current_bankroll, unit_size FROM bankroll WHERE user_id=$1", [userId]),
      pool.query<{ result: SettledResult }>("SELECT result FROM counted_bets WHERE user_id=$1 AND result IN ('win','loss','push') ORDER BY COALESCE(graded_at, bet_date), id", [userId]),
      pool.query<{ kind: "win" | "loss"; event: string; amount: string; bet_date: Date }>(
        `(SELECT 'win' AS kind, event, profit_loss AS amount, bet_date FROM counted_bets WHERE user_id=$1 AND result='win' ORDER BY profit_loss DESC LIMIT 1)
         UNION ALL
         (SELECT 'loss' AS kind, event, profit_loss AS amount, bet_date FROM counted_bets WHERE user_id=$1 AND result='loss' ORDER BY profit_loss ASC LIMIT 1)`, [userId]),
      pool.query<GroupRow & { dimension: string }>(
        `SELECT dimension, name, COUNT(*) FILTER (WHERE result IN ('win','loss')) AS decisions, COUNT(*) FILTER (WHERE result='win') AS wins, SUM(profit_loss) AS profit_loss
         FROM counted_bets, LATERAL (VALUES ('sport', sport), ('market', bet_type), ('book', sportsbook)) AS d(dimension, name)
         WHERE user_id=$1 AND result <> 'pending' GROUP BY dimension, name`, [userId]),
      pool.query<{ total: string }>("SELECT COALESCE(SUM(amount),0) AS total FROM bankroll_rewards WHERE user_id=$1", [userId]),
    ]);
    const metrics = result.rows[0];
    const results = settled.rows.map((row) => row.result);
    const extreme = (kind: "win" | "loss") => {
      const row = extremes.rows.find((item) => item.kind === kind);
      return row ? { amount: Number(row.amount), event: row.event, date: row.bet_date.toISOString() } : null;
    };
    const group = (dimension: string) => bestGroup(groups.rows.filter((row) => row.dimension === dimension));
    res.json({
      ...metrics,
      roi: Number(metrics.settled_stake) ? Number(metrics.total_pl) / Number(metrics.settled_stake) * 100 : 0,
      win_rate: Number(metrics.decisions) ? Number(metrics.wins) / Number(metrics.decisions) * 100 : 0,
      settled_bets: results.length,
      total_bets: Number(metrics.active_bets) + results.length,
      longest_win_streak: longestWinStreak(results),
      current_streak: currentStreak(results),
      biggest_win: extreme("win"),
      biggest_loss: extreme("loss"),
      best_sport: group("sport"),
      best_market: group("market"),
      best_sportsbook: group("book"),
      rewards_earned: Number(rewards.rows[0].total),
      available: overview.available,
      bankroll: bankroll.rows[0],
    });
  } catch (error) {
    next(error);
  }
}));

router.get("/performance", asyncHandler(async (req: ProfileRequest, res, next) => {
  try {
    const bySport = await pool.query(
      `SELECT sport AS name, COUNT(*) FILTER (WHERE result IN ('win','loss')) AS decisions,
        COUNT(*) FILTER (WHERE result='win') AS wins, SUM(profit_loss) AS profit_loss
       FROM counted_bets WHERE user_id=$1 AND result != 'pending' GROUP BY sport ORDER BY SUM(profit_loss) DESC`,
      [profileUser(req).id],
    );
    const byBook = await pool.query(
      `SELECT sportsbook AS name, COUNT(*) FILTER (WHERE result IN ('win','loss')) AS decisions,
        COUNT(*) FILTER (WHERE result='win') AS wins, SUM(profit_loss) AS profit_loss
       FROM counted_bets WHERE user_id=$1 AND result != 'pending' GROUP BY sportsbook ORDER BY SUM(profit_loss) DESC`,
      [profileUser(req).id],
    );
    const monthly = await pool.query(
      `SELECT TO_CHAR(date_trunc('month', bet_date), 'Mon') AS month,
        SUM(profit_loss) AS profit_loss
       FROM counted_bets WHERE user_id=$1 AND result != 'pending' AND bet_date >= NOW() - INTERVAL '6 months'
       GROUP BY date_trunc('month', bet_date) ORDER BY date_trunc('month', bet_date)`,
      [profileUser(req).id],
    );
    const daily = await pool.query(
      `SELECT TO_CHAR(date_trunc('day', bet_date), 'Mon DD') AS day,
        SUM(profit_loss) AS profit_loss FROM counted_bets WHERE user_id=$1 AND result != 'pending'
        AND bet_date >= NOW() - INTERVAL '14 days'
        GROUP BY date_trunc('day', bet_date) ORDER BY date_trunc('day', bet_date)`,
      [profileUser(req).id],
    );
    const byType = await pool.query(
      `SELECT bet_type AS name, COUNT(*) FILTER (WHERE result IN ('win','loss')) AS decisions,
        COUNT(*) FILTER (WHERE result='win') AS wins, SUM(profit_loss) AS profit_loss
       FROM counted_bets WHERE user_id=$1 AND result != 'pending' GROUP BY bet_type ORDER BY SUM(profit_loss) DESC`,
      [profileUser(req).id],
    );
    const byLeague = await pool.query(
      `SELECT league AS name, COUNT(*) FILTER (WHERE result IN ('win','loss')) AS decisions,
        COUNT(*) FILTER (WHERE result='win') AS wins, SUM(profit_loss) AS profit_loss
       FROM counted_bets WHERE user_id=$1 AND result != 'pending' AND league <> ''
       GROUP BY league ORDER BY SUM(profit_loss) DESC`,
      [profileUser(req).id],
    );
    res.json({ bySport: bySport.rows, byBook: byBook.rows, monthly: monthly.rows, daily: daily.rows, byType: byType.rows, byLeague: byLeague.rows });
  } catch (error) {
    next(error);
  }
}));

export default router;
