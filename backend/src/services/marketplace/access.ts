/**
 * The paywall rule, in one place. True when `$1` (the viewer) may see everything about post `p`.
 * `access_until` is only ever written from verified Stripe data (payments.service.ts); admins can read
 * premium picks to handle reports and disputes.
 */
export const PREMIUM_UNLOCKED = `(p.access = 'free' OR p.user_id = $1
  OR (p.reveal_after_settlement AND p.result <> 'pending')
  OR EXISTS (SELECT 1 FROM creator_subscriptions cs WHERE cs.subscriber_id = $1 AND cs.creator_id = p.user_id AND cs.access_until > NOW())
  OR EXISTS (SELECT 1 FROM creator_access_grants cg WHERE cg.user_id = $1 AND cg.creator_id = p.user_id AND cg.expires_at > NOW())
  OR EXISTS (SELECT 1 FROM users au WHERE au.id = $1 AND au.role = 'admin'))`;

/** What a creator may show on a locked pick. The selection, line and analysis are never on this list. */
export const PREVIEW_FIELDS = ["event", "market", "eventStart", "odds", "sportsbook", "units"] as const;
export type PreviewField = typeof PREVIEW_FIELDS[number];
export const DEFAULT_PREVIEW: Array<PreviewField> = ["market", "eventStart"];
