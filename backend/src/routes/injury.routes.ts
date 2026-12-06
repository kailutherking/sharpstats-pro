import { Router } from "express";
import { asyncHandler } from "../middleware/asyncHandler";
import { rewardOn } from "../services/rewards.service";
import rateLimit from "express-rate-limit";
import { requireProfile } from "../middleware/profile";
import { injuryImpact, injuryReport, playerInjury, teamInjuries } from "../controllers/injury.controller";

const router = Router();
router.use(asyncHandler(requireProfile));

const refreshLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 6,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.query.refresh !== "true",
  message: { error: "Injury refresh limit reached. Wait a minute before refreshing again." },
});

router.get("/", refreshLimit, rewardOn("injury_view", (req) => ({ ref: String(req.query.league ?? "").toLowerCase().slice(0, 12) || "nba", league: String(req.query.league ?? "").toLowerCase().slice(0, 12) || "nba" })), asyncHandler(injuryReport));
router.get("/impact", asyncHandler(injuryImpact));
router.get("/player/:id", rewardOn("player_research", (req) => ({ ref: String(req.params.id), league: String(req.query.league ?? "").toLowerCase().slice(0, 12) || "nba" })), asyncHandler(playerInjury));
router.get("/team/:id", rewardOn("team_research", (req) => ({ ref: `${String(req.query.league ?? "nba").toLowerCase().slice(0, 12)}:${String(req.params.id)}`, league: String(req.query.league ?? "nba").toLowerCase().slice(0, 12) })), asyncHandler(teamInjuries));

export default router;
