-- Creator marketplace (3.6.0): optional accounts, published picks, premium access, payments ledger, moderation.
-- Additive: no existing row is deleted. Rollback: src/db/rollback/009_creator_marketplace.down.sql.

-- Optional accounts. A browser profile becomes an account when an email and password are added.
ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(10) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS age_confirmed_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS restricted_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS restricted_reason VARCHAR(300);
ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_customer_id VARCHAR(80) UNIQUE;

CREATE TABLE account_sessions (
  token_hash CHAR(64) PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX account_sessions_user_idx ON account_sessions(user_id);

-- One-time email links. Only hashes are stored.
CREATE TABLE account_tokens (
  token_hash CHAR(64) PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose VARCHAR(10) NOT NULL CHECK (purpose IN ('verify', 'reset')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX account_tokens_user_idx ON account_tokens(user_id);

ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS preferred_markets TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS email JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE social_links (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform VARCHAR(12) NOT NULL CHECK (platform IN ('instagram','x','discord','tiktok','youtube','twitch','facebook','threads','website')),
  url VARCHAR(300) NOT NULL DEFAULT '' CHECK (url = '' OR url LIKE 'https://%'),
  username VARCHAR(40) NOT NULL DEFAULT '',
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, platform),
  CHECK (url <> '' OR username <> '')
);

-- Published picks reuse posts, so feeds, comments, reactions and leaderboards keep working.
ALTER TABLE posts ADD COLUMN access VARCHAR(8) NOT NULL DEFAULT 'free' CHECK (access IN ('free', 'premium'));
ALTER TABLE posts ADD COLUMN self_reported BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE posts ADD COLUMN preview_fields TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE posts ADD COLUMN reveal_after_settlement BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE posts ADD COLUMN settlement_source VARCHAR(200);
-- Hidden from feeds, still counted in the author's record.
ALTER TABLE posts ADD COLUMN removed_at TIMESTAMPTZ;
ALTER TABLE posts ADD COLUMN removed_by VARCHAR(10) CHECK (removed_by IN ('author', 'moderator'));
ALTER TABLE posts DROP CONSTRAINT IF EXISTS posts_result_check;
ALTER TABLE posts ADD CONSTRAINT posts_result_check CHECK (result IN ('pending', 'win', 'loss', 'push', 'void'));
ALTER TABLE posts ADD CONSTRAINT posts_premium_verified_check CHECK (access = 'free' OR (kind = 'pick' AND NOT self_reported AND locked));
CREATE INDEX posts_access_idx ON posts(access, created_at DESC) WHERE kind = 'pick' AND removed_at IS NULL;
CREATE INDEX posts_open_picks_idx ON posts(event_start) WHERE kind = 'pick' AND result = 'pending';

-- The market behind a pick: what the grader needs, kept apart from the bet so resetting a bankroll can't orphan it.
CREATE TABLE pick_details (
  post_id BIGINT PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
  sport VARCHAR(8) NOT NULL,
  game_id VARCHAR(100) NOT NULL,
  home_team VARCHAR(120) NOT NULL,
  away_team VARCHAR(120) NOT NULL,
  market_type VARCHAR(20) NOT NULL,
  period VARCHAR(12) NOT NULL,
  selection VARCHAR(180) NOT NULL,
  participant VARCHAR(120) NOT NULL DEFAULT '',
  point NUMERIC(10, 3),
  book_key VARCHAR(40) NOT NULL,
  line_id VARCHAR(700),
  odds_american INTEGER NOT NULL,
  price_seen_at TIMESTAMPTZ,
  closing_american INTEGER,
  espn_event_id VARCHAR(40),
  result_value NUMERIC(10, 3),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE pick_revisions (
  id BIGSERIAL PRIMARY KEY,
  post_id BIGINT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  editor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  editor_role VARCHAR(10) NOT NULL CHECK (editor_role IN ('author', 'admin')),
  field VARCHAR(20) NOT NULL CHECK (field IN ('analysis', 'result')),
  previous_value TEXT NOT NULL,
  new_value TEXT NOT NULL,
  reason VARCHAR(300) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX pick_revisions_post_idx ON pick_revisions(post_id, created_at);

-- The terms of a published pick never change, whatever the application code does.
CREATE FUNCTION reject_pick_term_changes() RETURNS TRIGGER AS $$
BEGIN
  IF OLD.kind = 'pick' AND (
    NEW.user_id, NEW.kind, NEW.event, NEW.event_id, NEW.market_key, NEW.bet_type, NEW.selection, NEW.line_value, NEW.odds, NEW.units,
    NEW.sportsbook, NEW.event_start, NEW.locked, NEW.self_reported, NEW.access, NEW.created_at
  ) IS DISTINCT FROM (
    OLD.user_id, OLD.kind, OLD.event, OLD.event_id, OLD.market_key, OLD.bet_type, OLD.selection, OLD.line_value, OLD.odds, OLD.units,
    OLD.sportsbook, OLD.event_start, OLD.locked, OLD.self_reported, OLD.access, OLD.created_at
  ) THEN
    RAISE EXCEPTION 'The original terms of a published pick cannot be changed';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER posts_immutable_pick_terms BEFORE UPDATE ON posts FOR EACH ROW EXECUTE FUNCTION reject_pick_term_changes();

CREATE TABLE saved_posts (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id BIGINT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, post_id)
);
CREATE INDEX saved_posts_post_idx ON saved_posts(post_id);

CREATE TABLE creators (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  headline VARCHAR(140) NOT NULL DEFAULT '',
  application VARCHAR(1000) NOT NULL DEFAULT '',
  disclosure VARCHAR(500) NOT NULL DEFAULT '',
  terms_accepted_at TIMESTAMPTZ NOT NULL,
  stripe_account_id VARCHAR(80) UNIQUE,
  charges_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  payouts_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  review_note VARCHAR(500) NOT NULL DEFAULT '',
  reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX creators_status_idx ON creators(status, created_at);

CREATE TABLE creator_plans (
  id SERIAL PRIMARY KEY,
  creator_id INTEGER NOT NULL REFERENCES creators(user_id) ON DELETE CASCADE,
  name VARCHAR(60) NOT NULL,
  description VARCHAR(300) NOT NULL DEFAULT '',
  price_cents INTEGER NOT NULL CHECK (price_cents > 0),
  currency CHAR(3) NOT NULL DEFAULT 'usd',
  trial_days INTEGER NOT NULL DEFAULT 0 CHECK (trial_days BETWEEN 0 AND 90),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX creator_plans_one_active_idx ON creator_plans(creator_id) WHERE active;

-- Written only from verified Stripe data. access_until is the single value the paywall checks.
CREATE TABLE creator_subscriptions (
  id BIGSERIAL PRIMARY KEY,
  subscriber_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  creator_id INTEGER NOT NULL REFERENCES creators(user_id) ON DELETE CASCADE,
  plan_id INTEGER REFERENCES creator_plans(id) ON DELETE SET NULL,
  stripe_subscription_id VARCHAR(80) NOT NULL UNIQUE,
  status VARCHAR(20) NOT NULL,
  price_cents INTEGER NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'usd',
  commission_percent NUMERIC(5, 2) NOT NULL,
  current_period_end TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
  past_due_since TIMESTAMPTZ,
  access_until TIMESTAMPTZ,
  canceled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX creator_subscriptions_access_idx ON creator_subscriptions(subscriber_id, creator_id, access_until);
CREATE INDEX creator_subscriptions_creator_idx ON creator_subscriptions(creator_id, status);

-- Free promotional access given by a creator.
CREATE TABLE creator_access_grants (
  creator_id INTEGER NOT NULL REFERENCES creators(user_id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (creator_id, user_id)
);

-- Money received, one row per paid invoice. Rows outlive the accounts they refer to.
CREATE TABLE creator_earnings (
  id BIGSERIAL PRIMARY KEY,
  creator_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  subscriber_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  subscription_id BIGINT REFERENCES creator_subscriptions(id) ON DELETE SET NULL,
  stripe_invoice_id VARCHAR(80) NOT NULL UNIQUE,
  stripe_payment_intent_id VARCHAR(80) UNIQUE,
  currency CHAR(3) NOT NULL,
  gross_cents INTEGER NOT NULL CHECK (gross_cents >= 0),
  platform_fee_cents INTEGER NOT NULL CHECK (platform_fee_cents >= 0),
  creator_cents INTEGER NOT NULL CHECK (creator_cents >= 0),
  processing_fee_cents INTEGER,
  refunded_cents INTEGER NOT NULL DEFAULT 0 CHECK (refunded_cents >= 0),
  dispute_status VARCHAR(40),
  paid_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (platform_fee_cents + creator_cents = gross_cents),
  CHECK (refunded_cents <= gross_cents)
);
CREATE INDEX creator_earnings_creator_idx ON creator_earnings(creator_id, paid_at DESC);
CREATE INDEX creator_earnings_paid_idx ON creator_earnings(paid_at DESC);

CREATE TABLE creator_payouts (
  stripe_payout_id VARCHAR(80) PRIMARY KEY,
  creator_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  amount_cents BIGINT NOT NULL,
  currency CHAR(3) NOT NULL,
  status VARCHAR(20) NOT NULL,
  arrival_date TIMESTAMPTZ,
  failure_message VARCHAR(300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX creator_payouts_creator_idx ON creator_payouts(creator_id, created_at DESC);

-- Webhook inbox: the primary key makes redelivered events harmless.
CREATE TABLE payment_events (
  stripe_event_id VARCHAR(80) PRIMARY KEY,
  type VARCHAR(80) NOT NULL,
  object_id VARCHAR(80),
  status VARCHAR(10) NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'processed', 'ignored', 'failed')),
  error VARCHAR(500),
  attempts INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);
CREATE INDEX payment_events_created_idx ON payment_events(created_at DESC);

CREATE TABLE content_reports (
  id BIGSERIAL PRIMARY KEY,
  reporter_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  target_type VARCHAR(8) NOT NULL CHECK (target_type IN ('post', 'comment', 'profile')),
  target_id BIGINT NOT NULL,
  target_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  reason VARCHAR(20) NOT NULL CHECK (reason IN ('spam', 'impersonation', 'harassment', 'fraud', 'misleading', 'other')),
  details VARCHAR(500) NOT NULL DEFAULT '',
  status VARCHAR(10) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'actioned', 'dismissed')),
  resolution VARCHAR(300) NOT NULL DEFAULT '',
  resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX content_reports_status_idx ON content_reports(status, created_at DESC);
CREATE UNIQUE INDEX content_reports_once_idx ON content_reports(reporter_id, target_type, target_id) WHERE status = 'open';

CREATE TABLE admin_audit_log (
  id BIGSERIAL PRIMARY KEY,
  admin_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(40) NOT NULL,
  target VARCHAR(120) NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX admin_audit_log_created_idx ON admin_audit_log(created_at DESC);

CREATE TABLE platform_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO platform_settings(id) VALUES (1);

-- Existing single picks get their market details from the simulated bet, so they stay gradable after a bankroll reset.
INSERT INTO pick_details(post_id, sport, game_id, home_team, away_team, market_type, period, selection, participant, point, book_key, line_id, odds_american, closing_american, espn_event_id, result_value)
SELECT p.id, l.sport, l.game_id, l.home_team, l.away_team, l.market_type, l.period, l.selection, l.participant, l.point, l.book_key, l.line_id, l.odds_american, l.closing_american, l.espn_event_id, l.result_value
FROM posts p JOIN simulated_bets s ON s.bet_id = p.bet_id JOIN simulated_bet_legs l ON l.sim_bet_id = s.id
WHERE p.kind = 'pick' AND l.market_type <> 'future' AND (SELECT COUNT(*) FROM simulated_bet_legs x WHERE x.sim_bet_id = s.id) = 1;
