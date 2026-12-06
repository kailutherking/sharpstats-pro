import { Router } from "express";
import { asyncHandler } from "../middleware/asyncHandler";
import rateLimit from "express-rate-limit";
import { allGamesOfDay, leagueGamesOfDay } from "../controllers/gamesOfDay.controller";
import { requireProfile } from "../middleware/profile";
import type { ProfileRequest } from "../types";

const router = Router();
router.use(asyncHandler(requireProfile));

/** Manual refreshes rebuild every league and load props for each Game of the Day (Odds API credits). */
const refreshLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.query.refresh !== "true",
  keyGenerator: (req) => String((req as ProfileRequest).user?.id ?? req.ip),
  message: { error: "Refresh limit reached. Games of the Day update every 15 minutes on their own." },
});

router.get("/", refreshLimit, asyncHandler(allGamesOfDay));
router.get("/:league", refreshLimit, asyncHandler(leagueGamesOfDay));

export default router;
