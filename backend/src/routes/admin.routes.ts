import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../middleware/asyncHandler";
import { profileUser, requireAdmin, requireProfile } from "../middleware/profile";
import { adminCreators, adminPayments, adminPicks, adminReports, adminUsers, auditLog, correctResult, refund, resolveReport, revenue, reviewCreator, setRestriction, suspiciousActivity, updateSettings } from "../services/marketplace/admin.service";
import { getSettings } from "../services/marketplace/settings.service";
import type { ProfileRequest } from "../types";

/** Every route needs an account whose role is admin, and every change is written to the audit log. */
const router = Router();
router.use(asyncHandler(requireProfile), requireAdmin);
const id = z.coerce.number().int().positive();
const page = z.object({ offset: z.coerce.number().int().min(0).max(100_000).default(0) });
const reason = z.string().trim().min(3).max(300);
const adminId = (req: ProfileRequest) => profileUser(req).id;

router.get("/revenue", asyncHandler(async (_req, res) => { res.json(await revenue()); }));
router.get("/users", asyncHandler(async (req, res) => { const query = page.extend({ q: z.string().trim().max(100).default("") }).parse(req.query); res.json({ users: await adminUsers(query.q, query.offset) }); }));
router.put("/users/:id/restriction", asyncHandler(async (req: ProfileRequest, res) => {
  await setRestriction(adminId(req), id.parse(req.params.id), z.object({ reason: reason.nullable() }).parse(req.body).reason);
  res.status(204).end();
}));
router.get("/creators", asyncHandler(async (req, res) => { const query = page.extend({ status: z.enum(["pending", "approved", "rejected", "suspended"]).optional() }).parse(req.query); res.json({ creators: await adminCreators(query.status ?? null, query.offset) }); }));
router.put("/creators/:id/status", asyncHandler(async (req: ProfileRequest, res) => {
  const body = z.object({ status: z.enum(["approved", "rejected", "suspended"]), note: z.string().trim().max(500).default("") }).parse(req.body);
  await reviewCreator(adminId(req), id.parse(req.params.id), body.status, body.note);
  res.status(204).end();
}));
router.get("/reports", asyncHandler(async (req, res) => { const query = page.extend({ status: z.enum(["open", "actioned", "dismissed"]).default("open") }).parse(req.query); res.json({ reports: await adminReports(query.status, query.offset), suspicious: await suspiciousActivity() }); }));
router.post("/reports/:id/resolve", asyncHandler(async (req: ProfileRequest, res) => {
  await resolveReport(adminId(req), id.parse(req.params.id), z.object({ action: z.enum(["dismiss", "remove_content", "none"]), note: z.string().trim().max(300).default("") }).parse(req.body));
  res.status(204).end();
}));
router.get("/picks", asyncHandler(async (req, res) => { res.json({ picks: await adminPicks(page.parse(req.query).offset) }); }));
router.post("/picks/:id/result", asyncHandler(async (req: ProfileRequest, res) => {
  const body = z.object({ result: z.enum(["win", "loss", "push", "void"]), reason }).parse(req.body);
  await correctResult(adminId(req), id.parse(req.params.id), body.result, body.reason);
  res.status(204).end();
}));
router.get("/payments", asyncHandler(async (req, res) => { res.json(await adminPayments(page.parse(req.query).offset)); }));
router.post("/payments/:id/refund", asyncHandler(async (req: ProfileRequest, res) => {
  await refund(adminId(req), id.parse(req.params.id), z.object({ amountCents: z.number().int().positive().nullable().default(null), endAccess: z.boolean().default(false), reason }).parse(req.body));
  res.status(204).end();
}));
router.get("/settings", asyncHandler(async (_req, res) => { res.json({ settings: await getSettings() }); }));
router.put("/settings", asyncHandler(async (req: ProfileRequest, res) => { res.json({ settings: await updateSettings(adminId(req), req.body) }); }));
router.get("/audit", asyncHandler(async (req, res) => { res.json({ entries: await auditLog(page.parse(req.query).offset) }); }));

export default router;
