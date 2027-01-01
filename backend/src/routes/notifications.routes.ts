import { Router } from "express";
import { asyncHandler } from "../middleware/asyncHandler";
import { z } from "zod";
import { profileUser, requireProfile } from "../middleware/profile";
import type { ProfileRequest } from "../types";
import { EMAIL_TYPES, emailPreferences, getPreferences, listNotifications, markRead, NOTIFICATION_TYPES, setEmailPreferences, setPreferences } from "../services/social/notification.service";

const router = Router();
router.use(asyncHandler(requireProfile));

router.get("/", asyncHandler(async (req: ProfileRequest, res) => {
  const query = z.object({ unread: z.enum(["true", "false"]).optional(), limit: z.coerce.number().int().min(1).max(100).default(30) }).parse(req.query);
  res.json(await listNotifications(profileUser(req).id, { limit: query.limit, unreadOnly: query.unread === "true" }));
}));

router.post("/read", asyncHandler(async (req: ProfileRequest, res) => {
  const body = z.object({ ids: z.array(z.number().int().positive()).max(200).optional(), all: z.boolean().optional() }).parse(req.body);
  res.json({ updated: await markRead(profileUser(req).id, body.all ? "all" : body.ids ?? []) });
}));

router.get("/preferences", asyncHandler(async (req: ProfileRequest, res) => {
  res.json({ preferences: await getPreferences(profileUser(req).id) });
}));

router.put("/preferences", asyncHandler(async (req: ProfileRequest, res) => {
  const changes = z.partialRecord(z.enum(NOTIFICATION_TYPES), z.boolean()).parse(req.body);
  res.json({ preferences: await setPreferences(profileUser(req).id, changes) });
}));

router.get("/email-preferences", asyncHandler(async (req: ProfileRequest, res) => {
  res.json({ preferences: await emailPreferences(profileUser(req).id) });
}));

router.put("/email-preferences", asyncHandler(async (req: ProfileRequest, res) => {
  const changes = z.partialRecord(z.enum(EMAIL_TYPES), z.boolean()).parse(req.body);
  res.json({ preferences: await setEmailPreferences(profileUser(req).id, changes) });
}));

export default router;
