-- Manual rollback of 009_creator_marketplace. Run with psql after deploying 3.x code, and take a backup first:
-- accounts, premium picks, subscriptions and the payments ledger are deleted.
BEGIN;
DROP TRIGGER IF EXISTS posts_immutable_pick_terms ON posts;
DROP FUNCTION IF EXISTS reject_pick_term_changes();
DROP TABLE IF EXISTS platform_settings, admin_audit_log, content_reports, payment_events, creator_payouts, creator_earnings,
  creator_access_grants, creator_subscriptions, creator_plans, creators, saved_posts, pick_revisions, pick_details, social_links, account_tokens, account_sessions;
-- 3.x can't enforce the paywall, so premium picks must not survive the rollback. Hidden posts would reappear.
DELETE FROM posts WHERE access = 'premium' OR removed_at IS NOT NULL;
ALTER TABLE posts DROP CONSTRAINT IF EXISTS posts_premium_verified_check;
ALTER TABLE posts DROP CONSTRAINT IF EXISTS posts_result_check;
UPDATE posts SET result = 'push' WHERE result = 'void';
ALTER TABLE posts ADD CONSTRAINT posts_result_check CHECK (result IN ('pending', 'win', 'loss', 'push'));
ALTER TABLE posts DROP COLUMN IF EXISTS access, DROP COLUMN IF EXISTS self_reported, DROP COLUMN IF EXISTS preview_fields, DROP COLUMN IF EXISTS reveal_after_settlement,
  DROP COLUMN IF EXISTS settlement_source, DROP COLUMN IF EXISTS removed_at, DROP COLUMN IF EXISTS removed_by;
DROP INDEX IF EXISTS posts_open_picks_idx;
ALTER TABLE user_preferences DROP COLUMN IF EXISTS email;
ALTER TABLE user_profiles DROP COLUMN IF EXISTS preferred_markets;
ALTER TABLE users DROP COLUMN IF EXISTS role, DROP COLUMN IF EXISTS email_verified_at, DROP COLUMN IF EXISTS age_confirmed_at,
  DROP COLUMN IF EXISTS restricted_at, DROP COLUMN IF EXISTS restricted_reason, DROP COLUMN IF EXISTS stripe_customer_id;
DELETE FROM schema_migrations WHERE version = '009';
COMMIT;
