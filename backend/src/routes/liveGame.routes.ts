import { Router } from "express";
import { asyncHandler } from "../middleware/asyncHandler";
import rateLimit from "express-rate-limit";
import { profileUser, requireProfile } from "../middleware/profile";
import { liveGame, liveGames, livePlayer } from "../controllers/liveGame.controller";
import { z, ZodError } from "zod";
import { LEAGUES } from '../providers/espnStats';
import type { League } from '../providers/espnStats';
import type { ProfileRequest } from "../types";
import { deleteChat, EmptyMessageError, gameChat, LIVE_REACTIONS, postChat, reactLive } from "../services/social/liveChat.service";
import { myLiveBets } from "../services/social/liveBetTracker.service";

const router = Router();
router.use(asyncHandler(requireProfile));

/** Forced refreshes skip the 10-second cache and call ESPN directly, so they are rate limited. */
const refreshLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 12,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.query.refresh !== "true",
  message: { error: "Live refresh limit reached. The tracker still updates every 15 seconds." },
});

router.get("/", refreshLimit, asyncHandler(liveGames));
router.get("/player/:id", asyncHandler(livePlayer));

const leagueSchema = z.enum(LEAGUES as [League, ...Array<League>]);
const eventId = z.string().regex(/^\d{1,14}$/);
const chatLimit = rateLimit({ windowMs: 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => String((req as ProfileRequest).user?.id ?? req.ip), message: { error: "You're chatting fast. Wait a few seconds." } });
const reactLimit = rateLimit({ windowMs: 60 * 1000, limit: 40, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => String((req as ProfileRequest).user?.id ?? req.ip), message: { error: "Too many reactions. Try again in a moment." } });

router.get("/:id/chat", asyncHandler(async (req: ProfileRequest, res, next) => {
  try {
    res.json(await gameChat(profileUser(req).id, leagueSchema.parse(String(req.query.league).toLowerCase()), eventId.parse(req.params.id)));
  } catch (error) {
    if (error instanceof ZodError) { res.status(400).json({ error: "Provide league and a game ID." }); return; }
    next(error);
  }
}));
router.post("/:id/chat", chatLimit, asyncHandler(async (req: ProfileRequest, res, next) => {
  try {
    const body = z.object({ league: leagueSchema, body: z.string().max(280) }).parse(req.body);
    res.status(201).json({ message: await postChat(profileUser(req).id, body.league, eventId.parse(req.params.id), body.body) });
  } catch (error) {
    if (error instanceof ZodError || error instanceof EmptyMessageError) { res.status(400).json({ error: error instanceof EmptyMessageError ? error.message : "Messages are up to 280 characters." }); return; }
    next(error);
  }
}));
router.post("/:id/reactions", reactLimit, asyncHandler(async (req: ProfileRequest, res, next) => {
  try {
    const body = z.object({ league: leagueSchema, reaction: z.enum(LIVE_REACTIONS), playId: z.string().regex(/^\d{1,40}$/).nullable().optional() }).parse(req.body);
    res.json(await reactLive(profileUser(req).id, body.league, eventId.parse(req.params.id), body.reaction, body.playId ?? null));
  } catch (error) {
    if (error instanceof ZodError) { res.status(400).json({ error: "Invalid reaction." }); return; }
    next(error);
  }
}));
router.delete("/chat/:messageId", asyncHandler(async (req: ProfileRequest, res, next) => {
  try {
    const removed = await deleteChat(profileUser(req).id, z.coerce.number().int().positive().parse(req.params.messageId));
    res.status(removed ? 204 : 404).end();
  } catch (error) {
    next(error);
  }
}));
router.get("/:id/my-bets", asyncHandler(async (req: ProfileRequest, res, next) => {
  try {
    res.json({ bets: await myLiveBets(profileUser(req).id, leagueSchema.parse(String(req.query.league).toLowerCase()), eventId.parse(req.params.id)) });
  } catch (error) {
    if (error instanceof ZodError) { res.status(400).json({ error: "Provide league and a game ID." }); return; }
    next(error);
  }
}));
router.get("/:id", refreshLimit, asyncHandler(liveGame));

export default router;
