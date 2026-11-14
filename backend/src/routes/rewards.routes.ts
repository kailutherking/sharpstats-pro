import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { rewardsSummary } from "../services/rewards.service";
import type { AuthRequest } from "../types";

/**
 * Research rewards of the simulated bankroll economy. Rewards are granted by the research
 * endpoints themselves; this only reports progress (and records the daily login).
 */
const router = Router();
router.use(requireAuth);

router.get("/", async (req: AuthRequest, res, next) => {
  try {
    res.json(await rewardsSummary(req.user!.id));
  } catch (error) {
    next(error);
  }
});

export default router;
