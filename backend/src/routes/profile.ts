import { Router } from "express";
import { asyncHandler } from "../middleware/asyncHandler";
import { z } from "zod";
import { pool } from "../db/pool";
import { profileUser, forgetDevice, requireProfile } from "../middleware/profile";
import type { ProfileRequest } from "../types";

const router = Router();
router.use(asyncHandler(requireProfile));

router.get("/", asyncHandler(async (req: ProfileRequest, res, next) => {
  try {
    const result = await pool.query<{ id: number; username: string; created_at: Date }>("SELECT id, username, created_at FROM users WHERE id=$1", [profileUser(req).id]);
    res.json({ user: result.rows[0] });
  } catch (error) {
    next(error);
  }
}));

router.put("/", asyncHandler(async (req: ProfileRequest, res, next) => {
  try {
    const data = z.object({ username: z.string().trim().min(2).max(40) }).parse(req.body);
    const result = await pool.query<{ id: number; username: string; created_at: Date }>("UPDATE users SET username=$1 WHERE id=$2 RETURNING id, username, created_at", [data.username, profileUser(req).id]);
    res.json({ user: result.rows[0] });
  } catch (error) {
    next(error);
  }
}));

/**
 * Reset Application Data: permanently deletes this browser's anonymous profile and everything tied to
 * it (bankroll, wagers, rewards, favorites, picks, notifications). The browser then starts a new profile.
 */
router.delete("/", asyncHandler(async (req: ProfileRequest, res, next) => {
  try {
    await pool.query("DELETE FROM users WHERE id=$1", [profileUser(req).id]);
    forgetDevice(profileUser(req).deviceHash);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}));

export default router;
