import type { PoolClient } from "pg";

/** Every account starts the simulated economy with this much virtual bankroll. */
export const STARTING_BANKROLL = 500;

/**
 * Recomputes the stored balance: starting bankroll + settled simulated P/L + research rewards.
 * Open stakes are not subtracted here; `bankrollOverview` reports them as exposure.
 */
export async function syncBankroll(client: Pick<PoolClient, "query">, userId: number): Promise<void> {
  await client.query(
    `UPDATE bankroll b SET current_bankroll = GREATEST(0, b.starting_bankroll +
      COALESCE((SELECT SUM(profit_loss) FROM bets WHERE user_id = $1), 0) +
      COALESCE((SELECT SUM(amount) FROM bankroll_rewards WHERE user_id = $1), 0)),
      updated_at = NOW() WHERE b.user_id = $1`,
    [userId],
  );
}
