import { Router } from "express";
import { asyncHandler } from "../middleware/asyncHandler";
import { z } from "zod";
import { pool } from "../db/pool";
import { profileUser, requireProfile } from "../middleware/profile";
import { STARTING_BANKROLL } from "../services/bets";
import { resetRewardCache } from "../services/rewards.service";
import { bankrollHistory, bankrollOverview } from "../services/simBetting.service";
import type { ProfileRequest } from "../types";

const router = Router();
router.use(asyncHandler(requireProfile));

router.get("/", asyncHandler(async (req: ProfileRequest, res, next) => {
  try {
    const result = await pool.query<{ starting_bankroll: string; current_bankroll: string; unit_size: string; updated_at: Date }>("SELECT starting_bankroll, current_bankroll, unit_size, updated_at FROM bankroll WHERE user_id=$1", [profileUser(req).id]);
    // `overview` adds what open bets have reserved: exposure, available balance and risk.
    res.json({ bankroll: result.rows[0] ?? null, overview: await bankrollOverview(profileUser(req).id) });
  } catch (error) {
    next(error);
  }
}));

/** Ledger of simulated bankroll movements plus the settled bankroll curve. */
router.get("/history", asyncHandler(async (req: ProfileRequest, res, next) => {
  try {
    const limit = z.coerce.number().int().min(1).max(1000).default(200).parse(req.query.limit);
    res.json(await bankrollHistory(profileUser(req).id, limit));
  } catch (error) {
    next(error);
  }
}));

/**
 * Unit size is the only bankroll setting. The starting bankroll is fixed by the simulated economy
 * ($500), and the balance only moves through simulated wagers and research rewards.
 */
router.put("/", asyncHandler(async (req: ProfileRequest, res, next) => {
  try {
    const data = z.object({ unit_size: z.coerce.number().gt(0).max(1_000_000) }).strict().parse(req.body);
    const result = await pool.query<{ starting_bankroll: string; current_bankroll: string; unit_size: string }>(
      `INSERT INTO bankroll(user_id, unit_size) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET unit_size=EXCLUDED.unit_size, updated_at=NOW()
       RETURNING starting_bankroll, current_bankroll, unit_size`,
      [profileUser(req).id, data.unit_size],
    );
    res.json({ bankroll: result.rows[0] });
  } catch (error) {
    next(error);
  }
}));

/**
 * Reset Bankroll: back to the $500 start with no history. Deletes this profile's wagers (open ones
 * included), bet slips, ledger and research rewards; favorites, preferences and community profile stay.
 * Shared picks keep their snapshot but lose the link to the deleted wager.
 */
router.post("/reset", asyncHandler(async (req: ProfileRequest, res, next) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const userId = profileUser(req).id;
    await client.query("DELETE FROM bankroll_transactions WHERE user_id=$1", [userId]);
    await client.query("DELETE FROM bets WHERE user_id=$1", [userId]);
    await client.query("DELETE FROM bet_slips WHERE user_id=$1", [userId]);
    await client.query("DELETE FROM bankroll_rewards WHERE user_id=$1", [userId]);
    await client.query(
      `INSERT INTO bankroll(user_id, starting_bankroll, current_bankroll) VALUES($1,$2,$2)
       ON CONFLICT (user_id) DO UPDATE SET starting_bankroll=$2, current_bankroll=$2, updated_at=NOW()`,
      [userId, STARTING_BANKROLL],
    );
    await client.query("COMMIT");
    resetRewardCache(userId);
    res.json({ bankroll: await bankrollOverview(userId) });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    next(error);
  } finally {
    client.release();
  }
}));

export default router;
