import { Router } from "express";
import { z } from "zod";
import { pool } from "../db/pool";
import { requireAuth } from "../middleware/auth";
import { bankrollHistory, bankrollOverview } from "../services/simBetting.service";
import type { AuthRequest } from "../types";

const router = Router();
router.use(requireAuth);

router.get("/", async (req: AuthRequest, res, next) => {
  try {
    const result = await pool.query("SELECT starting_bankroll, current_bankroll, unit_size, updated_at FROM bankroll WHERE user_id=$1", [req.user!.id]);
    // `simulation` adds what open simulated wagers have reserved: exposure, available balance and risk.
    res.json({ bankroll: result.rows[0] ?? null, simulation: await bankrollOverview(req.user!.id) });
  } catch (error) {
    next(error);
  }
});

/** Ledger of simulated bankroll movements plus the settled bankroll curve. */
router.get("/history", async (req: AuthRequest, res, next) => {
  try {
    const limit = z.coerce.number().int().min(1).max(1000).default(200).parse(req.query.limit);
    res.json(await bankrollHistory(req.user!.id, limit));
  } catch (error) {
    next(error);
  }
});

/**
 * Unit size is the only bankroll setting. The starting bankroll is fixed by the simulated economy
 * ($500), and the balance only moves through simulated wagers and research rewards.
 */
router.put("/", async (req: AuthRequest, res, next) => {
  try {
    const data = z.object({ unit_size: z.coerce.number().gt(0).max(1_000_000) }).strict().parse(req.body);
    const result = await pool.query(
      `INSERT INTO bankroll(user_id, unit_size) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET unit_size=EXCLUDED.unit_size, updated_at=NOW()
       RETURNING starting_bankroll, current_bankroll, unit_size`,
      [req.user!.id, data.unit_size],
    );
    res.json({ bankroll: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

export default router;
