-- Wagers that count toward analytics: everything except simulated wagers cancelled before the start
-- (stored as a push with the stake refunded). A cancelled bet is not a graded bet.
CREATE OR REPLACE VIEW counted_bets AS
  SELECT b.* FROM bets b
  WHERE NOT EXISTS (SELECT 1 FROM simulated_bets sb WHERE sb.bet_id = b.id AND sb.status = 'void');
