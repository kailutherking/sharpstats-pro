import { Router } from "express";
import { asyncHandler } from "../middleware/asyncHandler";
import { pool } from "../db/pool";
import { profileUser, requireProfile } from "../middleware/profile";
import type { ProfileRequest } from "../types";

/**
 * Wager history. Wagers are placed through the simulated bet slip (`POST /api/bet-slip`) and graded
 * automatically; there is no manual create, edit, delete, import or export.
 */
const router = Router();
router.use(asyncHandler(requireProfile));

router.get("/", asyncHandler(async (req: ProfileRequest, res, next) => {
  try {
    const search = typeof req.query.search === "string" && req.query.search.trim() ? `%${req.query.search.trim().slice(0, 100)}%` : null;
    const result = await pool.query(
      // "cancelled" marks wagers cancelled before the start (stored as a refunded push).
      `SELECT b.*, EXISTS (SELECT 1 FROM simulated_bets sb WHERE sb.bet_id = b.id AND sb.status = 'void') AS cancelled
       FROM bets b WHERE b.user_id = $1 AND ($2::text IS NULL OR
       b.event ILIKE $2 OR b.sport ILIKE $2 OR b.sportsbook ILIKE $2 OR b.league ILIKE $2 OR b.team_player ILIKE $2)
       ORDER BY b.bet_date DESC LIMIT 500`,
      [profileUser(req).id, search],
    );
    res.json({ bets: result.rows });
  } catch (error) {
    next(error);
  }
}));

export default router;
