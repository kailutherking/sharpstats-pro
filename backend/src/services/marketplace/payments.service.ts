import Stripe from "stripe";
import { pool } from "../../db/pool";
import { AppError } from "../../middleware/errors";
import { notify } from "../social/notification.service";
import { authorName } from "../social/pick.service";
import { appUrl } from "./email.service";
import { requirePremium } from "./launch";
import { getSettings, paymentsState } from "./settings.service";

/**
 * Stripe Connect subscriptions. The customer pays SharpStats on Stripe's hosted page; Stripe sends the
 * creator's share to their connected account and leaves the commission with the platform (destination
 * charges). Card data never reaches this server.
 *
 * Nothing here trusts the browser or an event's payload for access: every webhook is signature-checked, then
 * the object is read back from Stripe before anything is written.
 */

let client: Stripe | null = null;
export function stripe(): Stripe {
  const state = paymentsState();
  if (!state.enabled) { throw new AppError(state.reason, 503); }
  client ??= new Stripe(process.env.STRIPE_SECRET_KEY ?? "", { maxNetworkRetries: 2, timeout: 20_000 });
  return client;
}
/** Tests replace the network client; the paid-access rules around it stay real. */
export function setStripeClient(next: Stripe | null): void { client = next; }

const idOf = (value: string | { id: string } | null | undefined) => (typeof value === "string" ? value : value?.id ?? null);
const fromUnix = (seconds: number | null | undefined) => (seconds ? new Date(seconds * 1000) : null);
const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/* ---------- Creator payout accounts ---------- */

export async function creatorOnboarding(userId: number): Promise<{ url: string }> {
  requirePremium();
  const api = stripe();
  const creator = await pool.query<{ stripe_account_id: string | null; email: string | null }>("SELECT c.stripe_account_id, u.email FROM creators c JOIN users u ON u.id=c.user_id WHERE c.user_id=$1 AND c.status='approved'", [userId]);
  const row = creator.rows[0];
  if (!row) { throw new AppError("This is for approved creators.", 403); }
  let account = row.stripe_account_id;
  if (!account) {
    const created = await api.accounts.create({
      type: "express", email: row.email ?? undefined, capabilities: { transfers: { requested: true } }, metadata: { sharpstatsUserId: String(userId) },
      // Payouts are sent by runPayouts once the balance reaches the platform minimum.
      settings: { payouts: { schedule: { interval: "manual" } } },
    }, { idempotencyKey: `creator-account:${userId}` });
    account = created.id;
    await pool.query("UPDATE creators SET stripe_account_id=$2, updated_at=NOW() WHERE user_id=$1", [userId, account]);
  }
  const link = await api.accountLinks.create({ account, type: "account_onboarding", refresh_url: `${appUrl()}/creator-studio`, return_url: `${appUrl()}/creator-studio` });
  return { url: link.url };
}

async function syncAccount(accountId: string): Promise<void> {
  const account = await stripe().accounts.retrieve(accountId);
  await pool.query("UPDATE creators SET charges_enabled=$2, payouts_enabled=$3, updated_at=NOW() WHERE stripe_account_id=$1", [accountId, account.capabilities?.transfers === "active", account.payouts_enabled]);
}

/** Sends each creator's available balance to their bank once it reaches the platform minimum. */
export async function runPayouts(now = new Date()): Promise<number> {
  const api = stripe();
  const { minPayoutCents } = await getSettings();
  const accounts = await pool.query<{ stripe_account_id: string }>("SELECT stripe_account_id FROM creators WHERE stripe_account_id IS NOT NULL AND payouts_enabled AND status IN ('approved','rejected')");
  let sent = 0;
  for (const { stripe_account_id: stripeAccount } of accounts.rows) {
    try {
      const balance = await api.balance.retrieve({}, { stripeAccount });
      const available = balance.available.find((item) => item.currency === "usd")?.amount ?? 0;
      if (available < minPayoutCents) { continue; }
      await api.payouts.create({ amount: available, currency: "usd" }, { stripeAccount, idempotencyKey: `payout:${stripeAccount}:${now.toISOString().slice(0, 10)}` });
      sent += 1;
    } catch (error) { console.warn("Creator payout failed", error instanceof Error ? error.message : error); }
  }
  return sent;
}

export function startPayouts(): () => void {
  if (!paymentsState().enabled) { return () => undefined; }
  const timer = setInterval(() => { void runPayouts().catch((error: unknown) => console.warn("Payout run failed", error instanceof Error ? error.message : error)); }, 24 * 3_600_000);
  timer.unref();
  return () => clearInterval(timer);
}

/* ---------- Subscribing ---------- */

async function customerFor(userId: number): Promise<string> {
  const user = await pool.query<{ stripe_customer_id: string | null; email: string | null }>("SELECT stripe_customer_id, email FROM users WHERE id=$1", [userId]);
  const row = user.rows[0];
  if (row?.stripe_customer_id) { return row.stripe_customer_id; }
  const customer = await stripe().customers.create({ email: row?.email ?? undefined, metadata: { sharpstatsUserId: String(userId) } }, { idempotencyKey: `customer:${userId}` });
  await pool.query("UPDATE users SET stripe_customer_id=$2 WHERE id=$1", [userId, customer.id]);
  return customer.id;
}

export async function startCheckout(userId: number, planId: number): Promise<{ url: string }> {
  requirePremium();
  const api = stripe();
  const result = await pool.query<{ creator_id: number; name: string; price_cents: number; currency: string; trial_days: number; stripe_account_id: string | null; charges_enabled: boolean; handle: string; username: string; had_before: boolean; open: boolean }>(
    `SELECT pl.creator_id, pl.name, pl.price_cents, pl.currency, pl.trial_days, c.stripe_account_id, c.charges_enabled, p.handle, u.username,
       EXISTS(SELECT 1 FROM creator_subscriptions s WHERE s.subscriber_id=$2 AND s.creator_id=pl.creator_id) AS had_before,
       EXISTS(SELECT 1 FROM creator_subscriptions s WHERE s.subscriber_id=$2 AND s.creator_id=pl.creator_id AND s.status IN ('active','trialing','past_due')) AS open
     FROM creator_plans pl JOIN creators c ON c.user_id=pl.creator_id AND c.status='approved' JOIN users u ON u.id=c.user_id AND u.restricted_at IS NULL JOIN user_profiles p ON p.user_id=u.id
     WHERE pl.id=$1 AND pl.active`, [planId, userId]);
  const plan = result.rows[0];
  if (!plan) { throw new AppError("That plan is no longer offered.", 404); }
  if (plan.creator_id === userId) { throw new AppError("You can't subscribe to yourself."); }
  if (plan.open) { throw new AppError("You already have a subscription to this creator. Manage it under Subscriptions.", 409); }
  if (!plan.stripe_account_id || !plan.charges_enabled) { throw new AppError("This creator can't accept subscriptions yet.", 409); }
  const { commissionPercent } = await getSettings();
  const trial = plan.had_before ? 0 : plan.trial_days;
  const metadata = { subscriberId: String(userId), creatorId: String(plan.creator_id), planId: String(planId) };
  const terms = `${trial ? `Free for ${trial} days, then ` : ""}${dollars(plan.price_cents)} every month until you cancel. Cancel any time in SharpStats. Picks are opinions and don't guarantee results.`;
  const session = await api.checkout.sessions.create({
    mode: "subscription", customer: await customerFor(userId),
    line_items: [{ quantity: 1, price_data: { currency: plan.currency, unit_amount: plan.price_cents, recurring: { interval: "month" }, product_data: { name: `${plan.username} on SharpStats Pro: ${plan.name}` } } }],
    subscription_data: { application_fee_percent: commissionPercent, transfer_data: { destination: plan.stripe_account_id }, metadata, trial_period_days: trial || undefined },
    custom_text: { submit: { message: terms } }, metadata,
    success_url: `${appUrl()}/u/${plan.handle}?subscribed=1`, cancel_url: `${appUrl()}/u/${plan.handle}`,
  });
  if (!session.url) { throw new AppError("Checkout couldn't be opened. Try again.", 502); }
  return { url: session.url };
}

interface OwnedSubscription { stripe_subscription_id: string }
async function owned(userId: number, id: number): Promise<OwnedSubscription> {
  const result = await pool.query<OwnedSubscription>("SELECT stripe_subscription_id FROM creator_subscriptions WHERE id=$1 AND subscriber_id=$2", [id, userId]);
  if (!result.rows[0]) { throw new AppError("Subscription not found", 404); }
  return result.rows[0];
}

/** Cancelling keeps access to the end of the paid period; resuming undoes a cancellation before then. */
export async function setCancellation(userId: number, id: number, cancel: boolean): Promise<void> {
  const subscription = await owned(userId, id);
  await stripe().subscriptions.update(subscription.stripe_subscription_id, { cancel_at_period_end: cancel });
  await syncSubscription(subscription.stripe_subscription_id);
}

/** Stripe's own page for cards, receipts and cancellation. */
export async function billingPortal(userId: number): Promise<{ url: string }> {
  const user = await pool.query<{ stripe_customer_id: string | null }>("SELECT stripe_customer_id FROM users WHERE id=$1", [userId]);
  const customer = user.rows[0]?.stripe_customer_id;
  if (!customer) { throw new AppError("You don't have any billing details yet.", 404); }
  return { url: (await stripe().billingPortal.sessions.create({ customer, return_url: `${appUrl()}/subscriptions` })).url };
}

export async function mySubscriptions(userId: number) {
  const [subscriptions, history, grants] = await Promise.all([
    pool.query<{ id: string; handle: string; username: string; avatar_url: string | null; status: string; price_cents: number; current_period_end: Date | null; cancel_at_period_end: boolean; access_until: Date | null }>(
      `SELECT s.id, p.handle, u.username, p.avatar_url, s.status, s.price_cents, s.current_period_end, s.cancel_at_period_end, s.access_until FROM creator_subscriptions s
       JOIN users u ON u.id=s.creator_id JOIN user_profiles p ON p.user_id=u.id WHERE s.subscriber_id=$1 ORDER BY s.created_at DESC LIMIT 100`, [userId]),
    pool.query<{ id: string; username: string | null; gross_cents: number; refunded_cents: number; currency: string; paid_at: Date }>(
      "SELECT e.id, u.username, e.gross_cents, e.refunded_cents, e.currency, e.paid_at FROM creator_earnings e LEFT JOIN users u ON u.id=e.creator_id WHERE e.subscriber_id=$1 ORDER BY e.paid_at DESC LIMIT 100", [userId]),
    pool.query<{ handle: string; username: string; expires_at: Date }>(
      "SELECT p.handle, u.username, g.expires_at FROM creator_access_grants g JOIN users u ON u.id=g.creator_id JOIN user_profiles p ON p.user_id=u.id WHERE g.user_id=$1 AND g.expires_at > NOW() ORDER BY g.expires_at", [userId]),
  ]);
  const { refundPolicy } = await getSettings();
  return {
    payments: paymentsState(), refundPolicy,
    subscriptions: subscriptions.rows.map((row) => ({ id: Number(row.id), handle: row.handle, name: row.username, avatarUrl: row.avatar_url, status: row.status, priceCents: row.price_cents, renewsAt: row.current_period_end?.toISOString() ?? null, cancelling: row.cancel_at_period_end, accessUntil: row.access_until?.toISOString() ?? null, hasAccess: Boolean(row.access_until && row.access_until.getTime() > Date.now()) })),
    history: history.rows.map((row) => ({ id: Number(row.id), creator: row.username ?? "Former creator", amountCents: row.gross_cents, refundedCents: row.refunded_cents, currency: row.currency, paidAt: row.paid_at.toISOString() })),
    promotional: grants.rows.map((row) => ({ handle: row.handle, name: row.username, expiresAt: row.expires_at.toISOString() })),
  };
}

/* ---------- Webhooks ---------- */

/** When paid access ends for a subscription in this state. */
export function accessUntil(input: { status: string; periodEnd: Date | null; pastDueSince: Date | null; endedAt: Date | null; graceDays: number }): Date | null {
  if (input.status === "active" || input.status === "trialing") { return input.periodEnd; }
  if (input.status === "past_due" && input.pastDueSince) { return new Date(input.pastDueSince.getTime() + input.graceDays * 86_400_000); }
  // Cancelled, unpaid, incomplete or paused: nothing is owed beyond the moment it ended.
  return input.endedAt ?? new Date(0);
}

export interface SyncedSubscription { id: number; subscriberId: number; creatorId: number }

export async function syncSubscription(stripeId: string): Promise<SyncedSubscription | null> {
  const subscription = await stripe().subscriptions.retrieve(stripeId);
  const subscriberId = Number(subscription.metadata.subscriberId);
  const creatorId = Number(subscription.metadata.creatorId);
  // Not one of ours: the Stripe account may be used for other things.
  if (!subscriberId || !creatorId) { return null; }
  const item = subscription.items.data[0];
  const periodEnd = fromUnix(Math.max(0, ...subscription.items.data.map((entry) => entry.current_period_end)));
  const existing = await pool.query<{ past_due_since: Date | null }>("SELECT past_due_since FROM creator_subscriptions WHERE stripe_subscription_id=$1", [stripeId]);
  const pastDueSince = subscription.status === "past_due" ? existing.rows[0]?.past_due_since ?? new Date() : null;
  const { pastDueGraceDays } = await getSettings();
  const until = accessUntil({ status: subscription.status, periodEnd, pastDueSince, endedAt: fromUnix(subscription.ended_at), graceDays: pastDueGraceDays });
  const saved = await pool.query<{ id: string }>(
    `INSERT INTO creator_subscriptions(subscriber_id, creator_id, plan_id, stripe_subscription_id, status, price_cents, currency, commission_percent, current_period_end, cancel_at_period_end, past_due_since, access_until, canceled_at)
     SELECT $1,$2,(SELECT id FROM creator_plans WHERE id=$3),$4,$5,$6,$7,$8,$9,$10,$11,$12,$13 WHERE EXISTS(SELECT 1 FROM users WHERE id=$1) AND EXISTS(SELECT 1 FROM creators WHERE user_id=$2)
     ON CONFLICT (stripe_subscription_id) DO UPDATE SET status=EXCLUDED.status, current_period_end=EXCLUDED.current_period_end, cancel_at_period_end=EXCLUDED.cancel_at_period_end,
       past_due_since=EXCLUDED.past_due_since, access_until=EXCLUDED.access_until, canceled_at=EXCLUDED.canceled_at, updated_at=NOW()
     RETURNING id`,
    [subscriberId, creatorId, Number(subscription.metadata.planId) || null, stripeId, subscription.status, item?.price.unit_amount ?? 0, subscription.currency, subscription.application_fee_percent ?? 0,
      periodEnd, subscription.cancel_at_period_end || Boolean(subscription.cancel_at), pastDueSince, until, fromUnix(subscription.canceled_at)]);
  const id = saved.rows[0]?.id;
  return id ? { id: Number(id), subscriberId, creatorId } : null;
}

/** Records what Stripe actually charged and kept, not what our settings say it should have. */
async function recordInvoice(invoiceId: string, eventId: string): Promise<void> {
  const api = stripe();
  const invoice = await api.invoices.retrieve(invoiceId, { expand: ["payments"] });
  const subscriptionId = idOf(invoice.parent?.subscription_details?.subscription);
  if (!subscriptionId) { return; }
  const subscription = await syncSubscription(subscriptionId);
  if (!subscription || invoice.amount_paid <= 0) { return; }
  const paymentIntentId = idOf(invoice.payments?.data.find((entry) => entry.payment.type === "payment_intent")?.payment.payment_intent);
  const intent = paymentIntentId ? await api.paymentIntents.retrieve(paymentIntentId, { expand: ["latest_charge.balance_transaction"] }) : null;
  const charge = intent && typeof intent.latest_charge === "object" ? intent.latest_charge : null;
  const processing = charge && typeof charge.balance_transaction === "object" ? charge.balance_transaction?.fee ?? null : null;
  const row = await pool.query<{ commission_percent: string }>("SELECT commission_percent FROM creator_subscriptions WHERE id=$1", [subscription.id]);
  const fee = Math.min(invoice.amount_paid, intent?.application_fee_amount ?? Math.round(invoice.amount_paid * Number(row.rows[0]?.commission_percent ?? 0) / 100));
  await pool.query(
    `INSERT INTO creator_earnings(creator_id, subscriber_id, subscription_id, stripe_invoice_id, stripe_payment_intent_id, currency, gross_cents, platform_fee_cents, creator_cents, processing_fee_cents, refunded_cents, paid_at)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT (stripe_invoice_id) DO UPDATE SET processing_fee_cents=COALESCE(EXCLUDED.processing_fee_cents, creator_earnings.processing_fee_cents), updated_at=NOW()`,
    [subscription.creatorId, subscription.subscriberId, subscription.id, invoice.id, paymentIntentId, invoice.currency, invoice.amount_paid, fee, invoice.amount_paid - fee, processing, charge?.amount_refunded ?? 0, fromUnix(invoice.status_transitions.paid_at) ?? new Date()]);
  const [creator, subscriber] = await Promise.all([authorName(subscription.creatorId), authorName(subscription.subscriberId)]);
  await notify(invoice.billing_reason === "subscription_cycle"
    ? [{ userId: subscription.subscriberId, type: "subscription", title: `Your subscription to ${creator.name} renewed`, body: `${dollars(invoice.amount_paid)} was charged. Manage or cancel it under Subscriptions.`, link: { page: "Subscriptions" }, dedupeKey: `renewed:${eventId}` }]
    : [{ userId: subscription.creatorId, type: "subscription", title: `${subscriber.name} subscribed to your premium picks`, link: { page: "Creator Studio" }, dedupeKey: `subscribed:${eventId}` }]);
}

async function subscriptionNotice(stripeId: string | null, eventId: string, type: "payment_failed" | "subscription", text: (creator: string) => { title: string; body: string }): Promise<void> {
  const subscription = stripeId ? await syncSubscription(stripeId) : null;
  if (!subscription) { return; }
  const creator = await authorName(subscription.creatorId);
  await notify([{ userId: subscription.subscriberId, type, ...text(creator.name), link: { page: "Subscriptions" }, dedupeKey: `${type}:${eventId}` }]);
}

async function handle(event: Stripe.Event): Promise<boolean> {
  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed": await syncSubscription(event.data.object.id); return true;
    case "customer.subscription.trial_will_end":
      await subscriptionNotice(event.data.object.id, event.id, "subscription", (creator) => ({ title: `Your free trial of ${creator} ends soon`, body: "You'll be charged monthly after it ends. Cancel under Subscriptions if you don't want to continue." }));
      return true;
    case "invoice.paid": await recordInvoice(event.data.object.id, event.id); return true;
    case "invoice.payment_failed":
      await subscriptionNotice(idOf(event.data.object.parent?.subscription_details?.subscription), event.id, "payment_failed", (creator) => ({ title: `Payment for ${creator} failed`, body: "Update your payment method under Subscriptions to keep your access." }));
      return true;
    case "charge.refunded": {
      const charge = await stripe().charges.retrieve(event.data.object.id);
      await pool.query("UPDATE creator_earnings SET refunded_cents=LEAST(gross_cents, $2), updated_at=NOW() WHERE stripe_payment_intent_id=$1", [idOf(charge.payment_intent), charge.amount_refunded]);
      return true;
    }
    case "charge.dispute.created":
    case "charge.dispute.updated":
    case "charge.dispute.closed": {
      const dispute = await stripe().disputes.retrieve(event.data.object.id);
      await pool.query("UPDATE creator_earnings SET dispute_status=$2, updated_at=NOW() WHERE stripe_payment_intent_id=$1", [idOf(dispute.payment_intent), dispute.status]);
      return true;
    }
    case "account.updated": await syncAccount(event.data.object.id); return true;
    case "payout.created":
    case "payout.updated":
    case "payout.paid":
    case "payout.failed":
    case "payout.canceled": {
      if (!event.account) { return false; }
      const payout = await stripe().payouts.retrieve(event.data.object.id, {}, { stripeAccount: event.account });
      await pool.query(
        `INSERT INTO creator_payouts(stripe_payout_id, creator_id, amount_cents, currency, status, arrival_date, failure_message) SELECT $1, user_id, $3, $4, $5, $6, $7 FROM creators WHERE stripe_account_id=$2
         ON CONFLICT (stripe_payout_id) DO UPDATE SET status=EXCLUDED.status, arrival_date=EXCLUDED.arrival_date, failure_message=EXCLUDED.failure_message, updated_at=NOW()`,
        [payout.id, event.account, payout.amount, payout.currency, payout.status, fromUnix(payout.arrival_date), payout.failure_message?.slice(0, 300) ?? null]);
      return true;
    }
    default: return false;
  }
}

/** Platform and connected-account events arrive on separate Stripe endpoints, each with its own secret. */
function verify(body: Buffer, signature: string): Stripe.Event {
  const secrets = [process.env.STRIPE_WEBHOOK_SECRET, process.env.STRIPE_CONNECT_WEBHOOK_SECRET].filter((value) => value !== undefined && value !== "");
  for (const secret of secrets) {
    try { return Stripe.webhooks.constructEvent(body, signature, secret ?? ""); } catch { /* try the other endpoint's secret */ }
  }
  throw new AppError("Invalid webhook signature");
}

export async function receiveWebhook(body: Buffer, signature: string): Promise<"processed" | "ignored" | "duplicate"> {
  const { mode } = paymentsState();
  if (mode === "off") { throw new AppError("Payments are off", 503); }
  const event = verify(body, signature);
  if (event.livemode !== (mode === "live")) { throw new AppError("This event is from the other Stripe mode"); }
  const objectId = "id" in event.data.object && typeof event.data.object.id === "string" ? event.data.object.id : null;
  const claimed = await pool.query(
    `INSERT INTO payment_events(stripe_event_id, type, object_id) VALUES($1,$2,$3)
     ON CONFLICT (stripe_event_id) DO UPDATE SET attempts=payment_events.attempts + 1, status='received', error=NULL WHERE payment_events.status IN ('received','failed') RETURNING 1`, [event.id, event.type, objectId]);
  if (!claimed.rowCount) { return "duplicate"; }
  try {
    const status = await handle(event) ? "processed" : "ignored";
    await pool.query("UPDATE payment_events SET status=$2, processed_at=NOW() WHERE stripe_event_id=$1", [event.id, status]);
    return status;
  } catch (error) {
    // A failure is returned to Stripe as a 500, so it sends the event again.
    await pool.query("UPDATE payment_events SET status='failed', error=$2 WHERE stripe_event_id=$1", [event.id, (error instanceof Error ? error.message : String(error)).slice(0, 500)]);
    throw error;
  }
}

/* ---------- Refunds ---------- */

/** Refunds the customer and takes back the creator's share and the commission in proportion. */
export async function refundEarning(earningId: number, amountCents: number | null, endAccess: boolean): Promise<void> {
  const api = stripe();
  const result = await pool.query<{ stripe_payment_intent_id: string | null; gross_cents: number; refunded_cents: number; stripe_subscription_id: string | null }>(
    "SELECT e.stripe_payment_intent_id, e.gross_cents, e.refunded_cents, s.stripe_subscription_id FROM creator_earnings e LEFT JOIN creator_subscriptions s ON s.id=e.subscription_id WHERE e.id=$1", [earningId]);
  const row = result.rows[0];
  if (!row?.stripe_payment_intent_id) { throw new AppError("Payment not found", 404); }
  const left = row.gross_cents - row.refunded_cents;
  const amount = amountCents ?? left;
  if (amount <= 0 || amount > left) { throw new AppError(`Refund up to ${dollars(left)}.`); }
  await api.refunds.create({ payment_intent: row.stripe_payment_intent_id, amount, reverse_transfer: true, refund_application_fee: true }, { idempotencyKey: `refund:${earningId}:${row.refunded_cents}:${amount}` });
  await pool.query("UPDATE creator_earnings SET refunded_cents=GREATEST(refunded_cents, $2), updated_at=NOW() WHERE id=$1", [earningId, row.refunded_cents + amount]);
  if (endAccess && row.stripe_subscription_id) {
    await api.subscriptions.cancel(row.stripe_subscription_id);
    await syncSubscription(row.stripe_subscription_id);
  }
}

/** Stops renewals for a suspended creator. Subscribers keep what they have already paid for. */
export async function stopRenewals(creatorId: number): Promise<number> {
  if (!paymentsState().enabled) { return 0; }
  const rows = await pool.query<{ stripe_subscription_id: string }>("SELECT stripe_subscription_id FROM creator_subscriptions WHERE creator_id=$1 AND status IN ('active','trialing','past_due') AND NOT cancel_at_period_end", [creatorId]);
  for (const row of rows.rows) {
    await stripe().subscriptions.update(row.stripe_subscription_id, { cancel_at_period_end: true });
    await syncSubscription(row.stripe_subscription_id);
  }
  return rows.rows.length;
}
