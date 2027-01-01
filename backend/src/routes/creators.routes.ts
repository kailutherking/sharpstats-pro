import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { asyncHandler } from "../middleware/asyncHandler";
import { profileUser, requireAccount, requireProfile, requireUnrestricted } from "../middleware/profile";
import { applyAsCreator, applySchema, creatorProfileSchema, discover, discoverSchema, earnings, grantAccess, planSchema, requireApproved, revokeGrant, setPlan, studio, subscribers, updateCreator } from "../services/marketplace/creators.service";
import { premiumInterest, setPremiumInterest } from "../services/marketplace/launch";
import { billingPortal, creatorOnboarding, mySubscriptions, setCancellation, startCheckout } from "../services/marketplace/payments.service";
import type { ProfileRequest } from "../types";

const offset = z.object({ offset: z.coerce.number().int().min(0).max(100_000).default(0) });
const handle = z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,30}$/);
const writeLimit = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => String(profileUser(req).id), message: { error: "Slow down a little: too many actions in a minute." } });
const userId = (req: ProfileRequest) => profileUser(req).id;

/** Creator discovery is open to everyone. */
export const creatorsRouter = Router();
creatorsRouter.use(asyncHandler(requireProfile));
creatorsRouter.get("/", asyncHandler(async (req: ProfileRequest, res) => { res.json(await discover(userId(req), discoverSchema.parse(req.query))); }));
/** Who wants to hear when Premium Picks opens. Nothing is sold or reserved. */
creatorsRouter.get("/premium-interest", asyncHandler(async (req: ProfileRequest, res) => { res.json({ interested: await premiumInterest(userId(req)) }); }));
creatorsRouter.put("/premium-interest", writeLimit, asyncHandler(async (req: ProfileRequest, res) => { res.json({ interested: await setPremiumInterest(userId(req), z.object({ interested: z.boolean() }).parse(req.body).interested) }); }));

/** Creator Studio: each route acts only on the signed-in account's own creator profile. */
export const studioRouter = Router();
studioRouter.use(asyncHandler(requireProfile), requireAccount);
studioRouter.get("/", asyncHandler(async (req: ProfileRequest, res) => { res.json(await studio(userId(req))); }));
studioRouter.post("/apply", writeLimit, asyncHandler(requireUnrestricted), asyncHandler(async (req: ProfileRequest, res) => { await applyAsCreator(userId(req), applySchema.parse(req.body)); res.status(201).json(await studio(userId(req))); }));
studioRouter.put("/profile", writeLimit, asyncHandler(async (req: ProfileRequest, res) => { await updateCreator(userId(req), creatorProfileSchema.parse(req.body)); res.json(await studio(userId(req))); }));
studioRouter.put("/plan", writeLimit, asyncHandler(async (req: ProfileRequest, res) => { res.json({ plan: await setPlan(userId(req), z.object({ plan: planSchema.nullable() }).parse(req.body).plan) }); }));
studioRouter.get("/subscribers", asyncHandler(async (req: ProfileRequest, res) => { res.json(await subscribers(userId(req), offset.parse(req.query).offset)); }));
studioRouter.get("/earnings", asyncHandler(async (req: ProfileRequest, res) => { res.json(await earnings(userId(req), offset.parse(req.query).offset)); }));
studioRouter.post("/grants", writeLimit, asyncHandler(async (req: ProfileRequest, res) => {
  const body = z.object({ handle, days: z.number().int().min(1).max(90) }).parse(req.body);
  await grantAccess(userId(req), body.handle, body.days);
  res.status(201).json(await subscribers(userId(req), 0));
}));
studioRouter.delete("/grants/:handle", writeLimit, asyncHandler(async (req: ProfileRequest, res) => { await requireApproved(userId(req)); await revokeGrant(userId(req), handle.parse(req.params.handle)); res.status(204).end(); }));
studioRouter.post("/payout-account", writeLimit, asyncHandler(async (req: ProfileRequest, res) => { res.json(await creatorOnboarding(userId(req))); }));

/** Subscriptions the signed-in account pays for. */
export const subscriptionsRouter = Router();
subscriptionsRouter.use(asyncHandler(requireProfile), requireAccount);
subscriptionsRouter.get("/", asyncHandler(async (req: ProfileRequest, res) => { res.json(await mySubscriptions(userId(req))); }));
subscriptionsRouter.post("/checkout", writeLimit, asyncHandler(requireUnrestricted), asyncHandler(async (req: ProfileRequest, res) => {
  // Consent to the recurring charge is explicit; the price itself comes from the plan, never from the request.
  const body = z.object({ planId: z.number().int().positive(), acceptRecurring: z.literal(true) }).parse(req.body);
  res.json(await startCheckout(userId(req), body.planId));
}));
subscriptionsRouter.post("/portal", writeLimit, asyncHandler(async (req: ProfileRequest, res) => { res.json(await billingPortal(userId(req))); }));
subscriptionsRouter.put("/:id/cancellation", writeLimit, asyncHandler(async (req: ProfileRequest, res) => {
  await setCancellation(userId(req), z.coerce.number().int().positive().parse(req.params.id), z.object({ cancel: z.boolean() }).parse(req.body).cancel);
  res.json(await mySubscriptions(userId(req)));
}));
