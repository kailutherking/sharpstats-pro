import type { PoolClient } from "pg";
import { z } from "zod";
import { pool } from "../../db/pool";
import { AppError } from "../../middleware/errors";
import { notify } from "../social/notification.service";
import { getPost, resultUnits } from "../social/pick.service";
import { likePattern } from "./like";
import { refundEarning, stopRenewals } from "./payments.service";
import { getSettings, paymentsState, saveSettings } from "./settings.service";

/* ---------- Reports (any profile) ---------- */

export const reportSchema = z.object({
  targetType: z.enum(["post", "comment", "profile"]), targetId: z.number().int().positive(),
  reason: z.enum(["spam", "impersonation", "harassment", "fraud", "misleading", "other"]), details: z.string().trim().max(500).default(""),
});

export async function reportContent(userId: number, input: z.infer<typeof reportSchema>): Promise<void> {
  const owner = input.targetType === "post" ? (await getPost(userId, input.targetId)).author.userId
    : (await pool.query<{ user_id: number }>(input.targetType === "comment" ? "SELECT user_id FROM comments WHERE id=$1" : "SELECT user_id FROM user_profiles WHERE user_id=$1", [input.targetId])).rows[0]?.user_id;
  if (!owner) { throw new AppError("That content no longer exists.", 404); }
  if (owner === userId) { throw new AppError("You can't report your own content."); }
  await pool.query("INSERT INTO content_reports(reporter_id, target_type, target_id, target_user_id, reason, details) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING", [userId, input.targetType, input.targetId, owner, input.reason, input.details]);
}

/* ---------- Audit ---------- */

type Db = Pick<PoolClient, "query">;
async function audit(adminId: number, action: string, target: string, details: object = {}, db: Db = pool): Promise<void> {
  await db.query("INSERT INTO admin_audit_log(admin_id, action, target, details) VALUES($1,$2,$3,$4)", [adminId, action, target.slice(0, 120), JSON.stringify(details)]);
}

export async function auditLog(offset: number) {
  const rows = await pool.query<{ id: string; username: string | null; action: string; target: string; details: object; created_at: Date }>(
    "SELECT a.id, u.username, a.action, a.target, a.details, a.created_at FROM admin_audit_log a LEFT JOIN users u ON u.id=a.admin_id ORDER BY a.id DESC LIMIT 100 OFFSET $1", [offset]);
  return rows.rows.map((row) => ({ id: Number(row.id), admin: row.username ?? "Deleted account", action: row.action, target: row.target, details: row.details, at: row.created_at.toISOString() }));
}

/* ---------- Users and creators ---------- */

export async function adminUsers(q: string, offset: number) {
  const rows = await pool.query<{ id: number; username: string; handle: string | null; email: string | null; email_verified_at: Date | null; role: string; restricted_reason: string | null; restricted_at: Date | null; created_at: Date; picks: string; reports: string }>(
    `SELECT u.id, u.username, p.handle, u.email, u.email_verified_at, u.role, u.restricted_at, u.restricted_reason, u.created_at,
       (SELECT COUNT(*) FROM posts x WHERE x.user_id=u.id AND x.kind='pick') AS picks, (SELECT COUNT(*) FROM content_reports r WHERE r.target_user_id=u.id) AS reports
     FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id WHERE $1='' OR p.handle LIKE $2 OR lower(u.username) LIKE $2 OR u.email LIKE $2 ORDER BY u.id DESC LIMIT 50 OFFSET $3`,
    [q, likePattern(q), offset]);
  return rows.rows.map((row) => ({ id: row.id, name: row.username, handle: row.handle, email: row.email, emailVerified: Boolean(row.email_verified_at), role: row.role, restricted: row.restricted_at ? row.restricted_reason ?? "Restricted" : null, joinedAt: row.created_at.toISOString(), picks: Number(row.picks), reports: Number(row.reports) }));
}

export async function setRestriction(adminId: number, userId: number, reason: string | null): Promise<void> {
  if (adminId === userId) { throw new AppError("You can't restrict yourself."); }
  const result = await pool.query("UPDATE users SET restricted_at=CASE WHEN $2::text IS NULL THEN NULL ELSE NOW() END, restricted_reason=$2 WHERE id=$1", [userId, reason]);
  if (!result.rowCount) { throw new AppError("User not found", 404); }
  await audit(adminId, reason ? "restrict_user" : "unrestrict_user", `user:${userId}`, { reason });
}

export async function adminCreators(status: string | null, offset: number) {
  const rows = await pool.query<{ user_id: number; username: string; handle: string; email: string | null; email_verified_at: Date | null; status: string; headline: string; application: string; disclosure: string; review_note: string; created_at: Date; payouts_enabled: boolean; subscribers: string; sample: string; units: string }>(
    `SELECT c.user_id, u.username, p.handle, u.email, u.email_verified_at, c.status, c.headline, c.application, c.disclosure, c.review_note, c.created_at, c.payouts_enabled,
       (SELECT COUNT(*) FROM creator_subscriptions s WHERE s.creator_id=c.user_id AND s.access_until > NOW()) AS subscribers,
       (SELECT COUNT(*) FROM posts x WHERE x.user_id=c.user_id AND x.locked AND x.auto_graded AND x.result IN ('win','loss','push')) AS sample,
       (SELECT COALESCE(SUM(x.result_units), 0) FROM posts x WHERE x.user_id=c.user_id AND x.locked AND x.auto_graded) AS units
     FROM creators c JOIN users u ON u.id=c.user_id JOIN user_profiles p ON p.user_id=u.id WHERE $1::text IS NULL OR c.status=$1 ORDER BY (c.status='pending') DESC, c.created_at LIMIT 50 OFFSET $2`, [status, offset]);
  return rows.rows.map((row) => ({ userId: row.user_id, name: row.username, handle: row.handle, email: row.email, emailVerified: Boolean(row.email_verified_at), status: row.status, headline: row.headline, application: row.application, disclosure: row.disclosure, reviewNote: row.review_note, appliedAt: row.created_at.toISOString(), payoutsEnabled: row.payouts_enabled, subscribers: Number(row.subscribers), verifiedSample: Number(row.sample), units: Number(row.units) }));
}

export async function reviewCreator(adminId: number, userId: number, status: "approved" | "rejected" | "suspended", note: string): Promise<void> {
  if (adminId === userId && status === "approved") { throw new AppError("Another administrator has to approve your own application.", 403); }
  const result = await pool.query("UPDATE creators SET status=$2, review_note=$3, reviewed_by=$4, reviewed_at=NOW(), updated_at=NOW() WHERE user_id=$1", [userId, status, note, adminId]);
  if (!result.rowCount) { throw new AppError("Creator not found", 404); }
  const stopped = status === "suspended" ? await stopRenewals(userId) : 0;
  await audit(adminId, `creator_${status}`, `user:${userId}`, { note, renewalsStopped: stopped });
  const title = { approved: "You're approved as a premium creator", rejected: "Your creator application wasn't approved", suspended: "Your creator account is suspended" }[status];
  await notify([{ userId, type: "creator_status", title, body: note, link: { page: "Creator Studio" } }]);
}

/* ---------- Moderation ---------- */

export async function adminReports(status: string, offset: number) {
  const rows = await pool.query<{ id: string; target_type: string; target_id: string; reason: string; details: string; status: string; resolution: string; created_at: Date; reporter: string | null; handle: string | null; target_user_id: number | null; excerpt: string | null }>(
    `SELECT r.id, r.target_type, r.target_id, r.reason, r.details, r.status, r.resolution, r.created_at, ru.username AS reporter, tp.handle, r.target_user_id,
       CASE r.target_type WHEN 'post' THEN (SELECT concat_ws(' · ', x.selection, x.body) FROM posts x WHERE x.id=r.target_id) WHEN 'comment' THEN (SELECT x.body FROM comments x WHERE x.id=r.target_id) ELSE tp.bio END AS excerpt
     FROM content_reports r LEFT JOIN users ru ON ru.id=r.reporter_id LEFT JOIN user_profiles tp ON tp.user_id=r.target_user_id WHERE r.status=$1 ORDER BY r.created_at DESC LIMIT 50 OFFSET $2`, [status, offset]);
  return rows.rows.map((row) => ({ id: Number(row.id), targetType: row.target_type, targetId: Number(row.target_id), targetUserId: row.target_user_id, handle: row.handle, reason: row.reason, details: row.details, status: row.status, resolution: row.resolution, reporter: row.reporter ?? "Deleted account", excerpt: row.excerpt ?? "", createdAt: row.created_at.toISOString() }));
}

export async function resolveReport(adminId: number, reportId: number, input: { action: "dismiss" | "remove_content" | "none"; note: string }): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query<{ target_type: string; target_id: string }>("SELECT target_type, target_id FROM content_reports WHERE id=$1 AND status='open' FOR UPDATE", [reportId]);
    const report = found.rows[0];
    if (!report) { throw new AppError("That report is already resolved.", 409); }
    if (input.action === "remove_content") {
      if (report.target_type === "profile") { throw new AppError("Restrict the account to act on a profile report."); }
      await client.query(report.target_type === "post" ? "UPDATE posts SET removed_at=NOW(), removed_by='moderator' WHERE id=$1" : "DELETE FROM comments WHERE id=$1", [report.target_id]);
    }
    await client.query("UPDATE content_reports SET status=$2, resolution=$3, resolved_by=$4, resolved_at=NOW() WHERE id=$1", [reportId, input.action === "dismiss" ? "dismissed" : "actioned", input.note, adminId]);
    await audit(adminId, `report_${input.action}`, `${report.target_type}:${report.target_id}`, { reportId, note: input.note }, client);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

export async function adminPicks(offset: number) {
  const rows = await pool.query<{ id: string; handle: string; access: string; selection: string | null; event: string | null; result: string; settlement_source: string | null; self_reported: boolean; removed_by: string | null; created_at: Date }>(
    "SELECT p.id, pr.handle, p.access, p.selection, p.event, p.result, p.settlement_source, p.self_reported, p.removed_by, p.created_at FROM posts p JOIN user_profiles pr ON pr.user_id=p.user_id WHERE p.kind='pick' AND p.visibility <> 'private' ORDER BY p.id DESC LIMIT 50 OFFSET $1", [offset]);
  return rows.rows.map((row) => ({ id: Number(row.id), handle: row.handle, access: row.access, selection: row.selection, event: row.event, result: row.result, source: row.settlement_source, selfReported: row.self_reported, removedBy: row.removed_by, createdAt: row.created_at.toISOString() }));
}

/** Fixes a wrong grade. The old result, the new one and the reason stay in the pick's public history. */
export async function correctResult(adminId: number, postId: number, result: "win" | "loss" | "push" | "void", reason: string): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query<{ result: string; odds: string; units: string; started: boolean }>("SELECT result, odds, units, event_start <= NOW() AS started FROM posts WHERE id=$1 AND kind='pick' AND NOT self_reported FOR UPDATE", [postId]);
    const pick = found.rows[0];
    if (!pick) { throw new AppError("Pick not found", 404); }
    if (!pick.started) { throw new AppError("That game hasn't started.", 409); }
    if (pick.result === result) { throw new AppError("The pick already has that result.", 409); }
    await client.query("INSERT INTO pick_revisions(post_id, editor_id, editor_role, field, previous_value, new_value, reason) VALUES($1,$2,'admin','result',$3,$4,$5)", [postId, adminId, pick.result, result, reason]);
    await client.query("UPDATE posts SET result=$2, result_units=$3, auto_graded=locked, settled_at=COALESCE(settled_at, NOW()), settlement_source='Corrected by SharpStats' WHERE id=$1", [postId, result, resultUnits(result, Number(pick.odds), Number(pick.units))]);
    await audit(adminId, "correct_result", `post:${postId}`, { from: pick.result, to: result, reason }, client);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

const flag = (signal: string) => (row: { user_id: number; handle: string; n: string }) => ({ userId: row.user_id, handle: row.handle, signal, count: Number(row.n) });

/** Patterns worth a look. Nothing here acts on its own. */
export async function suspiciousActivity() {
  const [reported, burst, disputed] = await Promise.all([
    pool.query<{ user_id: number; handle: string; n: string }>("SELECT p.user_id, p.handle, COUNT(DISTINCT r.reporter_id) AS n FROM content_reports r JOIN user_profiles p ON p.user_id=r.target_user_id WHERE r.status='open' GROUP BY 1, 2 HAVING COUNT(DISTINCT r.reporter_id) >= 3 ORDER BY n DESC LIMIT 25"),
    pool.query<{ user_id: number; handle: string; n: string }>("SELECT p.user_id, p.handle, COUNT(*) AS n FROM posts x JOIN user_profiles p ON p.user_id=x.user_id WHERE x.created_at > NOW() - INTERVAL '1 hour' GROUP BY 1, 2 HAVING COUNT(*) >= 15 ORDER BY n DESC LIMIT 25"),
    pool.query<{ user_id: number; handle: string; n: string }>("SELECT p.user_id, p.handle, COUNT(*) AS n FROM creator_earnings e JOIN user_profiles p ON p.user_id=e.creator_id WHERE e.dispute_status IS NOT NULL AND e.paid_at > NOW() - INTERVAL '90 days' GROUP BY 1, 2 HAVING COUNT(*) >= 2 ORDER BY n DESC LIMIT 25"),
  ]);
  return [...reported.rows.map(flag("Reported by several people")), ...burst.rows.map(flag("Posts in the last hour")), ...disputed.rows.map(flag("Disputed payments in 90 days"))];
}

/* ---------- Money ---------- */

export async function revenue() {
  const [totals, subscriptions, failed, months] = await Promise.all([
    pool.query<Record<"gross" | "fee" | "creator" | "refunded" | "refunded_fee" | "processing" | "unknown_fees" | "disputes" | "paid_out", string>>(
      `SELECT COALESCE(SUM(gross_cents),0) AS gross, COALESCE(SUM(platform_fee_cents),0) AS fee, COALESCE(SUM(creator_cents),0) AS creator, COALESCE(SUM(refunded_cents),0) AS refunded,
         COALESCE(SUM(ROUND(refunded_cents::numeric * platform_fee_cents / NULLIF(gross_cents,0))),0) AS refunded_fee, COALESCE(SUM(processing_fee_cents),0) AS processing,
         COUNT(*) FILTER (WHERE processing_fee_cents IS NULL) AS unknown_fees, COUNT(*) FILTER (WHERE dispute_status IS NOT NULL AND dispute_status NOT IN ('won','warning_closed')) AS disputes,
         (SELECT COALESCE(SUM(amount_cents),0) FROM creator_payouts WHERE status='paid') AS paid_out FROM creator_earnings`),
    pool.query<{ active: string; mrr: string; cancelled: string; cancelling: string }>(
      `SELECT COUNT(*) FILTER (WHERE status IN ('active','trialing')) AS active, COALESCE(SUM(price_cents) FILTER (WHERE status='active'),0) AS mrr,
         COUNT(*) FILTER (WHERE status='canceled' AND canceled_at > NOW() - INTERVAL '30 days') AS cancelled, COUNT(*) FILTER (WHERE cancel_at_period_end AND status IN ('active','trialing')) AS cancelling FROM creator_subscriptions`),
    pool.query<{ n: string }>("SELECT COUNT(DISTINCT object_id) AS n FROM payment_events WHERE type='invoice.payment_failed' AND created_at > NOW() - INTERVAL '30 days'"),
    pool.query<{ month: string; gross: string; fee: string }>("SELECT to_char(date_trunc('month', paid_at), 'YYYY-MM') AS month, SUM(gross_cents) AS gross, SUM(platform_fee_cents) AS fee FROM creator_earnings WHERE paid_at > NOW() - INTERVAL '12 months' GROUP BY 1 ORDER BY 1"),
  ]);
  const t = totals.rows[0];
  const s = subscriptions.rows[0];
  return {
    payments: paymentsState(),
    grossCents: Number(t?.gross), platformCents: Number(t?.fee), creatorCents: Number(t?.creator), refundedCents: Number(t?.refunded), processingFeeCents: Number(t?.processing), paidOutCents: Number(t?.paid_out),
    /** Commission kept, less the share handed back in refunds and Stripe's processing fees. Taxes aren't included. */
    netCents: Number(t?.fee) - Number(t?.refunded_fee) - Number(t?.processing), paymentsMissingFees: Number(t?.unknown_fees), openDisputes: Number(t?.disputes),
    activeSubscriptions: Number(s?.active), mrrCents: Number(s?.mrr), cancelled30d: Number(s?.cancelled), cancelling: Number(s?.cancelling), failedPayments30d: Number(failed.rows[0]?.n),
    months: months.rows.map((row) => ({ month: row.month, grossCents: Number(row.gross), platformCents: Number(row.fee) })),
  };
}

export async function adminPayments(offset: number) {
  const [payments, events] = await Promise.all([
    pool.query<{ id: string; creator: string | null; subscriber: string | null; gross_cents: number; platform_fee_cents: number; refunded_cents: number; dispute_status: string | null; paid_at: Date }>(
      "SELECT e.id, c.username AS creator, s.username AS subscriber, e.gross_cents, e.platform_fee_cents, e.refunded_cents, e.dispute_status, e.paid_at FROM creator_earnings e LEFT JOIN users c ON c.id=e.creator_id LEFT JOIN users s ON s.id=e.subscriber_id ORDER BY e.paid_at DESC, e.id DESC LIMIT 50 OFFSET $1", [offset]),
    pool.query<{ stripe_event_id: string; type: string; status: string; error: string | null; attempts: number; created_at: Date }>("SELECT stripe_event_id, type, status, error, attempts, created_at FROM payment_events ORDER BY (status='failed') DESC, created_at DESC LIMIT 50"),
  ]);
  return {
    payments: payments.rows.map((row) => ({ id: Number(row.id), creator: row.creator ?? "Deleted account", subscriber: row.subscriber ?? "Deleted account", grossCents: row.gross_cents, platformCents: row.platform_fee_cents, refundedCents: row.refunded_cents, dispute: row.dispute_status, paidAt: row.paid_at.toISOString() })),
    events: events.rows.map((row) => ({ id: row.stripe_event_id, type: row.type, status: row.status, error: row.error, attempts: row.attempts, at: row.created_at.toISOString() })),
  };
}

export async function refund(adminId: number, earningId: number, input: { amountCents: number | null; endAccess: boolean; reason: string }): Promise<void> {
  await refundEarning(earningId, input.amountCents, input.endAccess);
  await audit(adminId, "refund", `payment:${earningId}`, input);
}

export async function updateSettings(adminId: number, changes: unknown) {
  const before = await getSettings();
  const after = await saveSettings(changes);
  await audit(adminId, "update_settings", "platform", { before, after });
  return after;
}
