import { Router } from "express";
import { asyncHandler } from "../middleware/asyncHandler";
import { rewardOn } from "../services/rewards.service";
import rateLimit from "express-rate-limit";
import { requireProfile } from "../middleware/profile";
import { oddsController } from "../controllers/odds.controller";

const router = Router();
router.use(asyncHandler(requireProfile));

/** Manual refreshes always hit the provider, so they are limited per client. */
const refreshLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 6,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Refresh limit reached. Odds keep updating automatically; try again in a minute." },
});

/** Per-game and prop requests can trigger priced provider calls on a cache miss. */
const onDemandLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many market requests. Wait a moment and try again." },
});

router.get("/stream", asyncHandler(oddsController.stream));
router.get("/live", asyncHandler(oddsController.live));
router.get("/movement", rewardOn("line_movement", (req) => ({ ref: `movement:${String(req.query.sport ?? "nba")}:${String(req.query.gameId ?? "all")}`.slice(0, 160), league: String(req.query.sport ?? "nba") })), asyncHandler(oddsController.movement));
router.get("/history", rewardOn("line_movement", (req) => {
  // A game line's price history (open, peak, every book) is line-movement analysis.
  const [gameId = "", market = ""] = String(req.query.sideId ?? "").split("|");
  return gameId && market && !market.startsWith("player_") ? { ref: `${gameId}|${market}`, league: String(req.query.sport ?? "") } : null;
}), rewardOn("prop_research", (req) => {
  // Opening a player prop's price history counts as researching that prop (any book).
  const sideId = String(req.query.sideId ?? "");
  const [gameId = "", market = "", participant = ""] = sideId.split("|");
  return market.startsWith("player_") && participant ? { ref: `${gameId}|${market}|${participant}`, league: String(req.query.sport ?? "") } : null;
}), asyncHandler(oddsController.history));
router.get("/arbitrage", rewardOn("market_tool", (req) => ({ ref: `arbitrage:${String(req.query.sport ?? "nba")}`, league: String(req.query.sport ?? "nba") })), asyncHandler(oddsController.arbitrage));
router.get("/ev", rewardOn("market_tool", (req) => ({ ref: `ev:${String(req.query.sport ?? "nba")}`, league: String(req.query.sport ?? "nba") })), asyncHandler(oddsController.ev));
router.get("/player-props", onDemandLimit, asyncHandler(oddsController.playerProps));
router.get("/props", onDemandLimit, asyncHandler(oddsController.playerProps));
router.get("/sportsbooks", asyncHandler(oddsController.sportsbooks));
router.get("/status", asyncHandler(oddsController.status));
router.get("/diagnostics", asyncHandler(oddsController.diagnostics));
router.get("/search", asyncHandler(oddsController.search));
router.get("/alerts", asyncHandler(oddsController.alerts));
router.post("/alerts/rules", asyncHandler(oddsController.createRule));
router.patch("/alerts/rules/:id", asyncHandler(oddsController.updateRule));
router.delete("/alerts/rules/:id", asyncHandler(oddsController.deleteRule));
router.get("/favorites", asyncHandler(oddsController.favorites));
router.put("/favorites", asyncHandler(oddsController.setFavorite));
router.get("/clv", asyncHandler(oddsController.clv));
router.get("/game/:id", onDemandLimit, rewardOn("book_compare", (req) => ({ ref: String(req.params.id).slice(0, 100), league: String(req.query.sport ?? "") })), asyncHandler(oddsController.game));
router.post("/refresh", refreshLimit, asyncHandler(oddsController.refresh));
// The Make A Bet market list loads the same board with context=slip; only the Odds screen counts as odds research.
router.get("/", rewardOn("odds_view", (req) => req.query.context === "slip" ? null : { ref: String(req.query.sport ?? "nba").slice(0, 12), league: String(req.query.sport ?? "nba").slice(0, 12) }), asyncHandler(oddsController.board));

export default router;
