import { z } from "zod";
import { pool } from "../../db/pool";
import { AppError } from "../../middleware/errors";
import { SPORT_CONFIG } from "../oddsCatalog";
import type { OddsSport } from "../oddsCatalog";
import { round2 } from "../simGrading";
import { likePattern } from "./like";
import { notify } from "../social/notification.service";
import { verifiedPerformance } from "./performance.service";
import { requirePremium } from "./launch";
import { getSettings, paymentsState } from "./settings.service";

export interface PlanView { id: number; name: string; description: string; priceCents: number; currency: string; trialDays: number }
export interface CreatorCard { headline: string; disclosure: string; plan: PlanView | null; hasAccess: boolean; canSubscribe: boolean; accessUntil: string | null }
interface PlanRow { id: number; name: string; description: string; price_cents: number; currency: string; trial_days: number }

const planView = (row: PlanRow): PlanView => ({ id: row.id, name: row.name, description: row.description, priceCents: row.price_cents, currency: row.currency, trialDays: row.trial_days });

async function activePlan(creatorId: number): Promise<PlanView | null> {
  const result = await pool.query<PlanRow>("SELECT id, name, description, price_cents, currency, trial_days FROM creator_plans WHERE creator_id=$1 AND active", [creatorId]);
  return result.rows[0] ? planView(result.rows[0]) : null;
}

/** The creator part of a public profile, or null when this person isn't an approved premium creator. */
export async function creatorBadge(viewerId: number, userId: number): Promise<CreatorCard | null> {
  const [creator, plan, access] = await Promise.all([
    pool.query<{ headline: string; disclosure: string; charges_enabled: boolean }>("SELECT headline, disclosure, charges_enabled FROM creators WHERE user_id=$1 AND status='approved'", [userId]),
    activePlan(userId),
    pool.query<{ until: Date | null }>(
      `SELECT MAX(until) AS until FROM (SELECT access_until AS until FROM creator_subscriptions WHERE subscriber_id=$1 AND creator_id=$2
         UNION ALL SELECT expires_at FROM creator_access_grants WHERE user_id=$1 AND creator_id=$2) a WHERE until > NOW()`, [viewerId, userId]),
  ]);
  const row = creator.rows[0];
  if (!row) { return null; }
  const until = access.rows[0]?.until ?? null;
  return { headline: row.headline, disclosure: row.disclosure, plan, hasAccess: viewerId === userId || Boolean(until), canSubscribe: Boolean(plan) && row.charges_enabled && paymentsState().enabled, accessUntil: until?.toISOString() ?? null };
}

/* ---------- Applying and profile ---------- */

export const applySchema = z.object({
  headline: z.string().trim().min(5).max(140), application: z.string().trim().min(30).max(1000), disclosure: z.string().trim().max(500).default(""), acceptTerms: z.literal(true),
});

async function eligibility(userId: number) {
  const [settings, user, performance] = await Promise.all([
    getSettings(), pool.query<{ age: number }>("SELECT EXTRACT(DAY FROM NOW() - created_at)::int AS age FROM users WHERE id=$1", [userId]), verifiedPerformance(userId),
  ]);
  const { minAccountAgeDays, minVerifiedPicks } = settings.eligibility;
  const requirements = [
    { label: `Profile at least ${minAccountAgeDays} days old`, met: (user.rows[0]?.age ?? 0) >= minAccountAgeDays },
    { label: `${minVerifiedPicks} verified, settled picks`, met: performance.all.sample >= minVerifiedPicks },
  ];
  return { requirements, eligible: requirements.every((item) => item.met) };
}

export async function applyAsCreator(userId: number, input: z.infer<typeof applySchema>): Promise<void> {
  requirePremium();
  if (!(await eligibility(userId)).eligible) { throw new AppError("You don't meet the creator requirements yet.", 403); }
  const result = await pool.query(
    `INSERT INTO creators(user_id, headline, application, disclosure, terms_accepted_at) VALUES($1,$2,$3,$4,NOW())
     ON CONFLICT (user_id) DO UPDATE SET headline=EXCLUDED.headline, application=EXCLUDED.application, disclosure=EXCLUDED.disclosure, terms_accepted_at=NOW(), status='pending', updated_at=NOW()
     WHERE creators.status='rejected'`, [userId, input.headline, input.application, input.disclosure]);
  if (!result.rowCount) { throw new AppError("You've already applied.", 409); }
}

export const creatorProfileSchema = z.object({ headline: z.string().trim().min(5).max(140), disclosure: z.string().trim().max(500) });
export async function updateCreator(userId: number, input: z.infer<typeof creatorProfileSchema>): Promise<void> {
  await pool.query("UPDATE creators SET headline=$2, disclosure=$3, updated_at=NOW() WHERE user_id=$1", [userId, input.headline, input.disclosure]);
}

export async function requireApproved(userId: number): Promise<void> {
  const result = await pool.query("SELECT 1 FROM creators WHERE user_id=$1 AND status='approved'", [userId]);
  if (!result.rowCount) { throw new AppError("This is for approved creators.", 403); }
}

/* ---------- Plans and promotional access ---------- */

export const planSchema = z.object({ name: z.string().trim().min(2).max(60), description: z.string().trim().max(300).default(""), priceCents: z.number().int(), trialDays: z.number().int().min(0).default(0) });

/** One plan is on sale at a time. Replacing it leaves current subscribers on the price they agreed to. */
export async function setPlan(userId: number, input: z.infer<typeof planSchema> | null): Promise<PlanView | null> {
  if (input) { requirePremium(); }
  await requireApproved(userId);
  const settings = await getSettings();
  if (input) {
    if (input.priceCents < settings.minPriceCents || input.priceCents > settings.maxPriceCents) { throw new AppError(`Choose a price from $${(settings.minPriceCents / 100).toFixed(2)} to $${(settings.maxPriceCents / 100).toFixed(2)}.`); }
    if (input.trialDays > settings.maxPromoDays) { throw new AppError(`Free trials can last up to ${settings.maxPromoDays} days.`); }
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT 1 FROM creators WHERE user_id=$1 FOR UPDATE", [userId]);
    await client.query("UPDATE creator_plans SET active=FALSE, updated_at=NOW() WHERE creator_id=$1 AND active", [userId]);
    if (input) { await client.query("INSERT INTO creator_plans(creator_id, name, description, price_cents, trial_days) VALUES($1,$2,$3,$4,$5)", [userId, input.name, input.description, input.priceCents, input.trialDays]); }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
  return activePlan(userId);
}

export async function grantAccess(creatorId: number, handle: string, days: number): Promise<void> {
  requirePremium();
  await requireApproved(creatorId);
  const { maxPromoDays } = await getSettings();
  if (days > maxPromoDays) { throw new AppError(`Promotional access can last up to ${maxPromoDays} days.`); }
  const result = await pool.query<{ user_id: number }>(
    `INSERT INTO creator_access_grants(creator_id, user_id, expires_at) SELECT $1, user_id, NOW() + make_interval(days => $3) FROM user_profiles WHERE handle=$2 AND user_id<>$1
     ON CONFLICT (creator_id, user_id) DO UPDATE SET expires_at=EXCLUDED.expires_at RETURNING user_id`, [creatorId, handle, days]);
  const userId = result.rows[0]?.user_id;
  if (!userId) { throw new AppError("No one uses that handle.", 404); }
  const creator = await pool.query<{ username: string; handle: string }>("SELECT u.username, p.handle FROM users u JOIN user_profiles p ON p.user_id=u.id WHERE u.id=$1", [creatorId]);
  await notify([{ userId, type: "subscription", title: `${creator.rows[0]?.username ?? "A creator"} gave you free premium access`, body: `It lasts ${days} day${days === 1 ? "" : "s"} and won't renew or charge you.`, link: { page: "Community", handle: creator.rows[0]?.handle } }]);
}

export async function revokeGrant(creatorId: number, handle: string): Promise<void> {
  await pool.query("DELETE FROM creator_access_grants g USING user_profiles p WHERE g.creator_id=$1 AND p.user_id=g.user_id AND p.handle=$2", [creatorId, handle]);
}

/* ---------- Creator Studio ---------- */

export async function studio(userId: number) {
  const creator = await pool.query<{ status: string; headline: string; disclosure: string; review_note: string; charges_enabled: boolean; payouts_enabled: boolean; stripe_account_id: string | null }>(
    "SELECT status, headline, disclosure, review_note, charges_enabled, payouts_enabled, stripe_account_id FROM creators WHERE user_id=$1", [userId]);
  const row = creator.rows[0];
  const settings = await getSettings();
  const [requirements, plan, performance, counts, money, months, curve, activity] = await Promise.all([
    eligibility(userId), activePlan(userId), verifiedPerformance(userId),
    pool.query<{ followers: string; subscribers: string; mrr: string; free: string; premium: string; grants: string }>(
      `SELECT (SELECT COUNT(*) FROM follows WHERE following_id=$1) AS followers,
         (SELECT COUNT(DISTINCT subscriber_id) FROM creator_subscriptions WHERE creator_id=$1 AND access_until > NOW()) AS subscribers,
         (SELECT COALESCE(SUM(price_cents * (100 - commission_percent) / 100), 0) FROM creator_subscriptions WHERE creator_id=$1 AND status='active' AND NOT cancel_at_period_end) AS mrr,
         (SELECT COUNT(*) FROM creator_access_grants WHERE creator_id=$1 AND expires_at > NOW()) AS grants,
         (SELECT COUNT(*) FROM posts WHERE user_id=$1 AND kind='pick' AND access='free' AND visibility <> 'private') AS free,
         (SELECT COUNT(*) FROM posts WHERE user_id=$1 AND kind='pick' AND access='premium') AS premium`, [userId]),
    pool.query<{ earned: string; paid_out: string; in_transit: string }>(
      `SELECT (SELECT COALESCE(SUM(creator_cents - ROUND(refunded_cents::numeric * creator_cents / NULLIF(gross_cents, 0))), 0) FROM creator_earnings WHERE creator_id=$1) AS earned,
         (SELECT COALESCE(SUM(amount_cents), 0) FROM creator_payouts WHERE creator_id=$1 AND status='paid') AS paid_out,
         (SELECT COALESCE(SUM(amount_cents), 0) FROM creator_payouts WHERE creator_id=$1 AND status IN ('pending','in_transit')) AS in_transit`, [userId]),
    pool.query<{ month: string; cents: string }>(
      `SELECT to_char(date_trunc('month', paid_at), 'YYYY-MM') AS month, SUM(creator_cents - ROUND(refunded_cents::numeric * creator_cents / NULLIF(gross_cents, 0))) AS cents
       FROM creator_earnings WHERE creator_id=$1 AND paid_at > NOW() - INTERVAL '12 months' GROUP BY 1 ORDER BY 1`, [userId]),
    pool.query<{ settled_at: Date; result_units: string }>(
      "SELECT settled_at, result_units FROM posts WHERE user_id=$1 AND kind='pick' AND locked AND auto_graded AND visibility <> 'private' AND result_units IS NOT NULL ORDER BY settled_at", [userId]),
    pool.query<{ title: string; created_at: Date }>("SELECT title, created_at FROM notifications WHERE user_id=$1 AND type IN ('follower','comment','subscription','pick_settled','creator_status') ORDER BY created_at DESC LIMIT 10", [userId]),
  ]);
  const c = counts.rows[0];
  const m = money.rows[0];
  let running = 0;
  return {
    status: row?.status ?? "none", headline: row?.headline ?? "", disclosure: row?.disclosure ?? "", reviewNote: row?.review_note ?? "",
    requirements: requirements.requirements, eligible: requirements.eligible, plan, payments: paymentsState(),
    payoutAccount: row?.stripe_account_id ? row.payouts_enabled && row.charges_enabled ? "ready" : "incomplete" : "none",
    terms: { commissionPercent: settings.commissionPercent, priceTiersCents: settings.priceTiersCents, minPriceCents: settings.minPriceCents, maxPriceCents: settings.maxPriceCents, maxPromoDays: settings.maxPromoDays, minPayoutCents: settings.minPayoutCents, refundPolicy: settings.refundPolicy },
    metrics: {
      followers: Number(c?.followers), activeSubscribers: Number(c?.subscribers), promotionalAccess: Number(c?.grants), monthlyRevenueCents: Math.round(Number(c?.mrr)), freePicks: Number(c?.free), premiumPicks: Number(c?.premium),
      totalEarningsCents: Number(m?.earned), paidOutCents: Number(m?.paid_out), pendingPayoutCents: Math.max(0, Number(m?.earned) - Number(m?.paid_out)), inTransitCents: Number(m?.in_transit),
    },
    performance,
    earningsByMonth: months.rows.map((item) => ({ month: item.month, cents: Number(item.cents) })),
    unitsCurve: curve.rows.map((item) => { running = round2(running + Number(item.result_units)); return { date: item.settled_at.toISOString(), units: running }; }),
    activity: activity.rows.map((item) => ({ title: item.title, at: item.created_at.toISOString() })),
  };
}

export async function subscribers(creatorId: number, offset: number) {
  const [subscriptions, grants] = await Promise.all([
    pool.query<{ handle: string; username: string; status: string; price_cents: number; cancel_at_period_end: boolean; access_until: Date | null; created_at: Date }>(
      `SELECT p.handle, u.username, s.status, s.price_cents, s.cancel_at_period_end, s.access_until, s.created_at FROM creator_subscriptions s JOIN users u ON u.id=s.subscriber_id JOIN user_profiles p ON p.user_id=u.id
       WHERE s.creator_id=$1 ORDER BY s.created_at DESC LIMIT 50 OFFSET $2`, [creatorId, offset]),
    pool.query<{ handle: string; username: string; expires_at: Date }>(
      "SELECT p.handle, u.username, g.expires_at FROM creator_access_grants g JOIN users u ON u.id=g.user_id JOIN user_profiles p ON p.user_id=u.id WHERE g.creator_id=$1 AND g.expires_at > NOW() ORDER BY g.expires_at LIMIT 200", [creatorId]),
  ]);
  return {
    subscriptions: subscriptions.rows.map((row) => ({ handle: row.handle, name: row.username, status: row.status, priceCents: row.price_cents, cancelling: row.cancel_at_period_end, accessUntil: row.access_until?.toISOString() ?? null, since: row.created_at.toISOString() })),
    grants: grants.rows.map((row) => ({ handle: row.handle, name: row.username, expiresAt: row.expires_at.toISOString() })),
  };
}

export async function earnings(creatorId: number, offset: number) {
  const [rows, payouts] = await Promise.all([
    pool.query<{ id: string; gross_cents: number; platform_fee_cents: number; creator_cents: number; refunded_cents: number; currency: string; dispute_status: string | null; paid_at: Date }>(
      "SELECT id, gross_cents, platform_fee_cents, creator_cents, refunded_cents, currency, dispute_status, paid_at FROM creator_earnings WHERE creator_id=$1 ORDER BY paid_at DESC, id DESC LIMIT 50 OFFSET $2", [creatorId, offset]),
    pool.query<{ amount_cents: string; currency: string; status: string; arrival_date: Date | null; failure_message: string | null; created_at: Date }>(
      "SELECT amount_cents, currency, status, arrival_date, failure_message, created_at FROM creator_payouts WHERE creator_id=$1 ORDER BY created_at DESC LIMIT 50", [creatorId]),
  ]);
  return {
    earnings: rows.rows.map((row) => ({ id: Number(row.id), grossCents: row.gross_cents, platformFeeCents: row.platform_fee_cents, creatorCents: row.creator_cents, refundedCents: row.refunded_cents, currency: row.currency, dispute: row.dispute_status, paidAt: row.paid_at.toISOString() })),
    payouts: payouts.rows.map((row) => ({ amountCents: Number(row.amount_cents), currency: row.currency, status: row.status, arrivesAt: row.arrival_date?.toISOString() ?? null, failure: row.failure_message, createdAt: row.created_at.toISOString() })),
  };
}

/* ---------- Discovery ---------- */

/** Below this many verified results, performance is shown with its sample size but never ranked. */
export const MIN_RANKED_SAMPLE = 20;
export const discoverSchema = z.object({
  category: z.enum(["all", "trending", "new", "free", "premium", "followed"]).default("all"),
  sort: z.enum(["trending", "followers", "picks", "roi", "price", "recent"]).optional(),
  sport: z.enum(["nba", "nfl", "mlb", "nhl", "ncaab"]).optional(),
  market: z.enum(["moneyline", "spread", "total", "team_total", "player_prop"]).optional(),
  q: z.string().trim().max(40).optional(),
  maxPriceCents: z.coerce.number().int().positive().optional(),
  offset: z.coerce.number().int().min(0).max(5000).default(0),
});
const MARKET_LABEL = { moneyline: "Moneyline", spread: "Spread", total: "Total", team_total: "Team total", player_prop: "Player prop" } as const;
const ORDER = {
  trending: "trend DESC, followers DESC", followers: "followers DESC", picks: "picks DESC", recent: "last_pick_at DESC NULLS LAST", price: "price_cents ASC NULLS LAST",
  roi: `(sample >= ${MIN_RANKED_SAMPLE}) DESC, CASE WHEN sample >= ${MIN_RANKED_SAMPLE} THEN roi END DESC NULLS LAST, sample DESC`,
} as const;
const PAGE = 24;

/** Public profiles with at least one published pick, plus approved premium creators. */
export async function discover(viewerId: number, query: z.infer<typeof discoverSchema>) {
  const sport: OddsSport | undefined = query.sport;
  const sort = query.sort ?? (query.category === "followed" ? "followers" : query.category === "new" ? "recent" : "trending");
  const rows = await pool.query<{
    user_id: number; handle: string; username: string; avatar_url: string | null; bio: string; headline: string | null; premium: boolean; price_cents: number | null; followers: string; is_following: boolean;
    picks: string; free_open: string; sample: string; wins: string; losses: string; pushes: string; units: string; roi: string | null; sports: Array<string> | null; last_pick_at: Date | null;
  }>(
    `WITH stats AS (
       SELECT user_id, COUNT(*) AS picks, COUNT(*) FILTER (WHERE access='free' AND result='pending' AND removed_at IS NULL) AS free_open,
         COUNT(*) FILTER (WHERE verified AND result IN ('win','loss','push')) AS sample, COUNT(*) FILTER (WHERE verified AND result='win') AS wins,
         COUNT(*) FILTER (WHERE verified AND result='loss') AS losses, COUNT(*) FILTER (WHERE verified AND result='push') AS pushes,
         COALESCE(SUM(result_units) FILTER (WHERE verified), 0) AS units,
         SUM(result_units) FILTER (WHERE verified) / NULLIF(SUM(units) FILTER (WHERE verified AND result IN ('win','loss')), 0) AS roi,
         array_agg(DISTINCT sport) AS sports, array_agg(DISTINCT bet_type) AS markets, MAX(created_at) AS last_pick_at
       FROM (SELECT *, (locked AND auto_graded AND NOT self_reported) AS verified FROM posts WHERE kind='pick' AND visibility='public') p GROUP BY user_id
     ), list AS (
       SELECT u.id AS user_id, pr.handle, u.username, pr.avatar_url, pr.bio, c.headline, c.user_id IS NOT NULL AS premium, pl.price_cents, u.created_at,
         (SELECT COUNT(*) FROM follows f WHERE f.following_id=u.id) AS followers,
         EXISTS(SELECT 1 FROM follows f WHERE f.following_id=u.id AND f.follower_id=$1) AS is_following,
         COALESCE(s.picks, 0) AS picks, COALESCE(s.free_open, 0) AS free_open, COALESCE(s.sample, 0) AS sample, COALESCE(s.wins, 0) AS wins, COALESCE(s.losses, 0) AS losses, COALESCE(s.pushes, 0) AS pushes,
         COALESCE(s.units, 0) AS units, s.roi, s.sports, s.markets, s.last_pick_at,
         (SELECT COUNT(*) FROM follows f WHERE f.following_id=u.id AND f.created_at > NOW() - INTERVAL '7 days')
           + (SELECT COUNT(*) FROM reactions r JOIN posts x ON x.id=r.post_id WHERE x.user_id=u.id AND r.user_id<>u.id AND r.created_at > NOW() - INTERVAL '7 days') AS trend
       FROM users u JOIN user_profiles pr ON pr.user_id=u.id LEFT JOIN creators c ON c.user_id=u.id AND c.status='approved'
         LEFT JOIN creator_plans pl ON pl.creator_id=c.user_id AND pl.active LEFT JOIN stats s ON s.user_id=u.id
       WHERE pr.is_public AND u.restricted_at IS NULL AND (s.picks > 0 OR c.user_id IS NOT NULL)
     )
     SELECT * FROM list WHERE ($2::text IS NULL OR $2 = ANY(sports)) AND ($3::text IS NULL OR $3 = ANY(markets))
       AND ($4::text IS NULL OR handle LIKE $4 OR lower(username) LIKE $4) AND ($5::int IS NULL OR price_cents <= $5)
       AND CASE $6 WHEN 'premium' THEN premium WHEN 'free' THEN free_open > 0 WHEN 'new' THEN created_at > NOW() - INTERVAL '60 days' WHEN 'trending' THEN trend > 0 ELSE TRUE END
     ORDER BY ${ORDER[sort]}, user_id LIMIT ${PAGE + 1} OFFSET $7`,
    [viewerId, sport ? SPORT_CONFIG[sport].label : null, query.market ? MARKET_LABEL[query.market] : null, query.q ? likePattern(query.q) : null, query.maxPriceCents ?? null, query.category, query.offset],
  );
  return {
    minRankedSample: MIN_RANKED_SAMPLE,
    nextOffset: rows.rows.length > PAGE ? query.offset + PAGE : null,
    creators: rows.rows.slice(0, PAGE).map((row) => ({
      userId: row.user_id, handle: row.handle, name: row.username, avatarUrl: row.avatar_url, about: row.headline || row.bio, premium: row.premium, priceCents: row.price_cents, followers: Number(row.followers), isFollowing: row.is_following, isMe: row.user_id === viewerId,
      picks: Number(row.picks), openFreePicks: Number(row.free_open), sports: row.sports ?? [], lastPickAt: row.last_pick_at?.toISOString() ?? null,
      verified: { sample: Number(row.sample), wins: Number(row.wins), losses: Number(row.losses), pushes: Number(row.pushes), units: round2(Number(row.units)), roi: row.roi === null ? null : Math.round(Number(row.roi) * 10_000) / 10_000 },
    })),
  };
}
