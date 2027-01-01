import { z } from "zod";
import { pool } from "../../db/pool";
import { AppError } from "../../middleware/errors";

/** Rules an administrator can change without a deploy. Stored as overrides on these defaults. */
export const settingsSchema = z.object({
  commissionPercent: z.number().min(0).max(50).multipleOf(0.01).default(15),
  /** Suggested monthly prices, in cents. */
  priceTiersCents: z.array(z.number().int().min(100).max(100_000)).min(1).max(6).default([999, 1999, 2999]),
  minPriceCents: z.number().int().min(100).max(100_000).default(499),
  maxPriceCents: z.number().int().min(100).max(100_000).default(9999),
  minPayoutCents: z.number().int().min(100).max(1_000_000).default(2500),
  /** Longest free trial or promotional access a creator can offer. */
  maxPromoDays: z.number().int().min(0).max(90).default(30),
  /** Days a subscriber keeps access while Stripe retries a failed payment. */
  pastDueGraceDays: z.number().int().min(0).max(14).default(3),
  refundPolicy: z.string().trim().min(1).max(1000).default("Subscriptions can be cancelled at any time and stay active until the end of the paid period. Ask support for a refund within 7 days if you were charged in error or couldn't access the content."),
  eligibility: z.object({
    minAccountAgeDays: z.number().int().min(0).max(365).default(14),
    minVerifiedPicks: z.number().int().min(0).max(1000).default(10),
  }).default({ minAccountAgeDays: 14, minVerifiedPicks: 10 }),
}).refine((value) => value.minPriceCents <= value.maxPriceCents, "The minimum price can't be above the maximum");

export type PlatformSettings = z.infer<typeof settingsSchema>;

export async function getSettings(): Promise<PlatformSettings> {
  const result = await pool.query<{ settings: unknown }>("SELECT settings FROM platform_settings WHERE id=1");
  return settingsSchema.parse(result.rows[0]?.settings ?? {});
}

export async function saveSettings(changes: unknown): Promise<PlatformSettings> {
  const input = z.record(z.string(), z.unknown()).parse(changes);
  const next = settingsSchema.safeParse({ ...await getSettings(), ...input });
  if (!next.success) {
    const issue = next.error.issues[0];
    throw new AppError(issue ? [issue.path.join("."), issue.message].filter(Boolean).join(": ") : "Check the settings and try again.");
  }
  await pool.query("INSERT INTO platform_settings(id, settings) VALUES(1, $1) ON CONFLICT (id) DO UPDATE SET settings=EXCLUDED.settings, updated_at=NOW()", [JSON.stringify(next.data)]);
  return next.data;
}

export interface PaymentsState { enabled: boolean; mode: "off" | "test" | "live"; reason: string }

/**
 * Whether real checkout is available. Off unless PAYMENTS_ENABLED=true and Stripe is configured. Live keys also
 * need PAYMENTS_LIVE_APPROVED=true, to be set only once Stripe has approved this business in writing.
 */
export function paymentsState(env: NodeJS.ProcessEnv = process.env): PaymentsState {
  if (env.PAYMENTS_ENABLED !== "true") { return { enabled: false, mode: "off", reason: "Paid subscriptions aren't available yet." }; }
  const key = env.STRIPE_SECRET_KEY ?? "";
  if (!key || !env.STRIPE_WEBHOOK_SECRET) { return { enabled: false, mode: "off", reason: "Payments aren't configured." }; }
  if (/^(sk|rk)_test_/.test(key)) { return { enabled: true, mode: "test", reason: "Stripe test mode: no real charges." }; }
  if (env.PAYMENTS_LIVE_APPROVED !== "true") { return { enabled: false, mode: "off", reason: "Paid subscriptions are waiting for payment-provider approval." }; }
  return { enabled: true, mode: "live", reason: "" };
}
