import express, { Router } from "express";
import { asyncHandler } from "../middleware/asyncHandler";
import { receiveWebhook } from "../services/marketplace/payments.service";

/** Mounted before express.json: Stripe signs the exact bytes it sent. */
const router = Router();
router.post("/webhook", express.raw({ type: "application/json", limit: "1mb" }), asyncHandler(async (req, res) => {
  const body: unknown = req.body;
  if (!Buffer.isBuffer(body)) { res.status(400).json({ error: "Expected a Stripe event" }); return; }
  res.json({ status: await receiveWebhook(body, req.header("stripe-signature") ?? "") });
}));

export default router;
