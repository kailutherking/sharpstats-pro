-- SharpStats Pro 3.6.0: people who asked to hear when Premium Picks opens.
CREATE TABLE premium_interest (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
