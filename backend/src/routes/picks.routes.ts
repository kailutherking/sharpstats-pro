import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { asyncHandler } from "../middleware/asyncHandler";
import { profileUser, requireProfile, requireUnrestricted } from "../middleware/profile";
import { listRevisions, publishPick, publishSchema, reviseAnalysis, savePick, selfGrade } from "../services/marketplace/picks.service";
import { ODDS_SPORTS, SPORT_CONFIG } from "../services/oddsCatalog";
import { listPosts } from "../services/social/pick.service";
import type { ProfileRequest } from "../types";

/** Published picks. Reading applies the paywall in pick.service, whatever the filters. */
const router = Router();
router.use(asyncHandler(requireProfile));
const write = [rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => String(profileUser(req).id), message: { error: "Slow down a little: too many actions in a minute." } }), asyncHandler(requireUnrestricted)];
const id = z.coerce.number().int().positive();
const PAGE = 20;

router.get("/", asyncHandler(async (req: ProfileRequest, res) => {
  const query = z.object({
    access: z.enum(["free", "premium"]).optional(), scope: z.enum(["all", "following", "mine", "saved"]).default("all"), sport: z.enum(ODDS_SPORTS).optional(),
    market: z.enum(["Moneyline", "Spread", "Total", "Team total", "Player prop"]).optional(), status: z.enum(["pending", "settled"]).optional(),
    sort: z.enum(["recent", "popular"]).default("recent"), offset: z.coerce.number().int().min(0).max(5000).default(0),
  }).parse(req.query);
  const viewer = profileUser(req).id;
  const picks = await listPosts(viewer, {
    kind: "pick", access: query.access, scope: query.scope === "following" ? "following" : "all", authorId: query.scope === "mine" ? viewer : undefined, savedOnly: query.scope === "saved",
    sport: query.sport ? SPORT_CONFIG[query.sport].label : undefined, betType: query.market, status: query.status, sort: query.sort, limit: PAGE + 1, offset: query.offset,
  });
  res.json({ picks: picks.slice(0, PAGE), nextOffset: picks.length > PAGE ? query.offset + PAGE : null });
}));
router.post("/", ...write, asyncHandler(async (req: ProfileRequest, res) => {
  const input = publishSchema.parse(req.body);
  res.status(201).json({ post: await publishPick(profileUser(req).id, input) });
}));
router.put("/:id/save", ...write, asyncHandler(async (req: ProfileRequest, res) => {
  res.json({ post: await savePick(profileUser(req).id, id.parse(req.params.id), z.object({ saved: z.boolean() }).parse(req.body).saved) });
}));
router.get("/:id/revisions", asyncHandler(async (req: ProfileRequest, res) => { res.json({ revisions: await listRevisions(profileUser(req).id, id.parse(req.params.id)) }); }));
router.post("/:id/revisions", ...write, asyncHandler(async (req: ProfileRequest, res) => {
  const body = z.object({ analysis: z.string().trim().max(500), reason: z.string().trim().min(3).max(300) }).parse(req.body);
  res.json({ post: await reviseAnalysis(profileUser(req).id, id.parse(req.params.id), body) });
}));
router.post("/:id/result", ...write, asyncHandler(async (req: ProfileRequest, res) => {
  res.json({ post: await selfGrade(profileUser(req).id, id.parse(req.params.id), z.object({ result: z.enum(["win", "loss", "push", "void"]) }).parse(req.body).result) });
}));

export default router;
