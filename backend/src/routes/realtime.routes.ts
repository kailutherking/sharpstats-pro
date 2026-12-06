import { Router } from "express";
import { asyncHandler } from "../middleware/asyncHandler";
import { profileUser, requireProfile } from "../middleware/profile";
import type { ProfileRequest } from "../types";
import { openRealtime, TOPIC_PATTERN } from "../services/social/realtime.service";

const router = Router();
router.use(asyncHandler(requireProfile));

/** Personal stream (notifications) without `topic`; live game chat and reactions with `topic=game:<league>:<id>`. */
router.get("/stream", (req: ProfileRequest, res) => {
  const topic = typeof req.query.topic === "string" ? req.query.topic : null;
  if (topic && !TOPIC_PATTERN.test(topic)) {
    res.status(400).json({ error: "Invalid topic" });
    return;
  }
  openRealtime(res, profileUser(req).id, topic);
});

export default router;
