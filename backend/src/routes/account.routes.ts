import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { asyncHandler } from "../middleware/asyncHandler";
import { bearerToken, profileUser, requireAccount, requireProfile } from "../middleware/profile";
import { accountStatus, changePassword, login, logout, normalizeEmail, register, requestReset, resendVerification, resetPassword, verifyEmail } from "../services/marketplace/account.service";
import type { ProfileRequest } from "../types";

/** Optional accounts. Everything else in SharpStats works without one. */
const router = Router();
const email = z.email().max(254);
const password = z.string().min(10).max(200);
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const limited = { windowMs: 15 * 60_000, standardHeaders: true, legacyHeaders: false, message: { error: "Too many attempts. Try again in 15 minutes." } };
const byIp = rateLimit({ ...limited, limit: 20 });
/** Per email as well, so spreading guesses across networks doesn't help. */
const byEmail = rateLimit({ ...limited, limit: 10, keyGenerator: (req) => { const parsed = z.object({ email }).safeParse(req.body); return parsed.success ? normalizeEmail(parsed.data.email) : "invalid"; } });

router.post("/login", byIp, byEmail, asyncHandler(async (req, res) => { res.json(await login(z.object({ email, password: z.string().min(1).max(200) }).parse(req.body))); }));
router.post("/forgot", byIp, byEmail, asyncHandler(async (req, res) => { await requestReset(z.object({ email }).parse(req.body).email); res.status(202).json({ sent: true }); }));
router.post("/reset", byIp, asyncHandler(async (req, res) => { const body = z.object({ token, password }).parse(req.body); res.json(await resetPassword(body.token, body.password)); }));
router.post("/verify-email", byIp, asyncHandler(async (req, res) => { await verifyEmail(z.object({ token }).parse(req.body).token); res.json({ verified: true }); }));

router.get("/", asyncHandler(requireProfile), asyncHandler(async (req: ProfileRequest, res) => { res.json(await accountStatus(profileUser(req))); }));
router.post("/register", byIp, asyncHandler(requireProfile), asyncHandler(async (req: ProfileRequest, res) => {
  const body = z.object({ email, password, over21: z.literal(true) }).parse(req.body);
  res.status(201).json(await register(profileUser(req), body));
}));
router.post("/logout", asyncHandler(async (req, res) => { const session = bearerToken(req); if (session) { await logout(session); } res.status(204).end(); }));
router.post("/password", byIp, asyncHandler(requireProfile), requireAccount, asyncHandler(async (req: ProfileRequest, res) => {
  const body = z.object({ current: z.string().min(1).max(200), next: password }).parse(req.body);
  res.json(await changePassword(profileUser(req).id, body.current, body.next));
}));
router.post("/resend-verification", byIp, asyncHandler(requireProfile), requireAccount, asyncHandler(async (req: ProfileRequest, res) => { res.json({ sent: await resendVerification(profileUser(req).id) }); }));

export default router;
