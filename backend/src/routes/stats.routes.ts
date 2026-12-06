import { Router } from "express";
import { rewardOn } from "../services/rewards.service";
import rateLimit from "express-rate-limit";
import { requireProfile } from "../middleware/profile";
import {
  favorites, leagueStats, playerProfile, refreshLeague, teamProfile, updateFavorite,
} from "../controllers/stats.controller";

const router = Router();
router.use(requireProfile);

/** Manual refreshes bypass the cache and hit the provider, so they are rate limited. */
const refreshLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 6,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.method === "GET" && req.query.refresh !== "true",
  message: { error: "Stats refresh limit reached. Wait a minute before refreshing again." },
});

router.get("/favorites", favorites);
router.put("/favorites", updateFavorite);
router.get("/player/:id", refreshLimit, rewardOn("player_research", (req) => ({ ref: `${String(req.params.id)}`, league: String(req.query.league ?? "").toLowerCase().slice(0, 12) })), playerProfile);
router.get("/team/:id", refreshLimit, rewardOn("team_research", (req) => ({ ref: `${String(req.query.league ?? "").toLowerCase().slice(0, 12)}:${String(req.params.id)}`, league: String(req.query.league ?? "").toLowerCase().slice(0, 12) })), teamProfile);
router.post("/:league/refresh", refreshLimit, refreshLeague);
router.get("/:league", refreshLimit, rewardOn("stats_view", (req) => ({ ref: String(req.params.league).toLowerCase().slice(0, 12), league: String(req.params.league).toLowerCase().slice(0, 12) })), leagueStats);

export default router;
