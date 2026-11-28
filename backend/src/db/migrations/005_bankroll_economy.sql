-- Simulated bankroll economy (1.9.0).
-- SharpStats becomes a sports research game: every user starts with $500 of virtual bankroll,
-- earns more through research activity, and wagers it only through the simulated bet slip.
-- Self-reported (manual) bets and the demo seed history no longer count. They are moved to
-- archive tables, not destroyed, so they can be inspected or restored by hand.

-- 1. Archive manual bets, and community picks built on them (with their comments and reactions).
CREATE TABLE IF NOT EXISTS archived_bets (LIKE bets INCLUDING DEFAULTS);
ALTER TABLE archived_bets ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
CREATE TABLE IF NOT EXISTS archived_posts (LIKE posts INCLUDING DEFAULTS);
ALTER TABLE archived_posts ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
CREATE TABLE IF NOT EXISTS archived_comments (LIKE comments INCLUDING DEFAULTS);
CREATE TABLE IF NOT EXISTS archived_reactions (LIKE reactions INCLUDING DEFAULTS);

CREATE TEMP TABLE manual_pick_posts ON COMMIT DROP AS
  SELECT p.id FROM posts p JOIN bets b ON b.id = p.bet_id WHERE b.source <> 'simulated';

INSERT INTO archived_comments SELECT c.* FROM comments c WHERE c.post_id IN (SELECT id FROM manual_pick_posts);
INSERT INTO archived_reactions SELECT r.* FROM reactions r WHERE r.post_id IN (SELECT id FROM manual_pick_posts);
INSERT INTO archived_posts SELECT p.*, NOW() FROM posts p WHERE p.id IN (SELECT id FROM manual_pick_posts);
DELETE FROM posts WHERE id IN (SELECT id FROM manual_pick_posts);

INSERT INTO archived_bets SELECT b.*, NOW() FROM bets b WHERE b.source <> 'simulated';
DELETE FROM bets WHERE source <> 'simulated';

-- 2. Fixed $500 starting bankroll. Unit size stays a user preference (default 2% of the start).
ALTER TABLE bankroll ALTER COLUMN starting_bankroll SET DEFAULT 500;
ALTER TABLE bankroll ALTER COLUMN current_bankroll SET DEFAULT 500;
ALTER TABLE bankroll ALTER COLUMN unit_size SET DEFAULT 10;
UPDATE bankroll SET starting_bankroll = 500, unit_size = 10;

-- 3. Rewards ledger. One row per counted activity per day (amount 0 once the daily cap is reached,
-- so missions still see the activity) plus one row per completed mission.
CREATE TABLE IF NOT EXISTS bankroll_rewards (
  id BIGSERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(24) NOT NULL,
  ref VARCHAR(160) NOT NULL DEFAULT '',
  league VARCHAR(12),
  label VARCHAR(200) NOT NULL DEFAULT '',
  amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  reward_day DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, kind, reward_day, ref)
);
CREATE INDEX IF NOT EXISTS bankroll_rewards_user_day_idx ON bankroll_rewards(user_id, reward_day DESC, created_at DESC);

-- Rewards appear in the bankroll ledger next to stakes, payouts and refunds.
ALTER TABLE bankroll_transactions DROP CONSTRAINT IF EXISTS bankroll_transactions_kind_check;
ALTER TABLE bankroll_transactions ADD CONSTRAINT bankroll_transactions_kind_check
  CHECK (kind IN ('stake', 'payout', 'refund', 'adjustment', 'reward'));
-- Old "starting bankroll changed" adjustments describe an economy that no longer exists.
DELETE FROM bankroll_transactions WHERE kind = 'adjustment' AND sim_bet_id IS NULL;

-- 4. Recompute balances: $500 + settled simulated P/L + rewards (none yet).
UPDATE bankroll br SET current_bankroll = GREATEST(0, 500 +
  COALESCE((SELECT SUM(profit_loss) FROM bets WHERE user_id = br.user_id), 0)), updated_at = NOW();
