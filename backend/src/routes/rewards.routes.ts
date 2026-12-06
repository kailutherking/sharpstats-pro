import { Router } from "express";
import { asyncHandler } from "../middleware/asyncHandler";
import { profileUser, requireProfile } from "../middleware/profile";
import { rewardsSummary } from "../services/rewards.service";
import type { ProfileRequest } from "../types";

/**
 * Research rewards of the simulated bankroll economy. Rewards are granted by the research
 * endpoints themselves; this only reports progress (and records the daily login).
 */
const router = Router();
router.use(asyncHandler(requireProfile));

router.get("/", asyncHandler(async (req: ProfileRequest, res, next) => {
  try {
    res.json(await rewardsSummary(profileUser(req).id));
  } catch (error) {
    next(error);
  }
}));

export default router;
