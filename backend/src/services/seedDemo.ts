import bcrypt from "bcryptjs";
import { pool } from "../db/pool";
import { STARTING_BANKROLL } from "./bets";

/**
 * Creates the demo login (DEMO_EMAIL / DEMO_PASSWORD) with a clean account: the standard $500
 * starting bankroll and no history. Everything it shows comes from real data and its own activity.
 */
export async function seedDemoAccount(): Promise<void> {
  const email = (process.env.DEMO_EMAIL ?? "demo@sharpstats.pro").toLowerCase();
  const password = process.env.DEMO_PASSWORD ?? "SharpStats123!";
  const passwordHash = await bcrypt.hash(password, 12);
  const inserted = await pool.query<{ id: number }>(
    `INSERT INTO users(username,email,password_hash) VALUES('SharpStats Demo',$1,$2)
     ON CONFLICT(email) DO NOTHING RETURNING id`,
    [email, passwordHash],
  );
  if (inserted.rows[0]) {
    await pool.query(
      "INSERT INTO bankroll(user_id,starting_bankroll,current_bankroll,unit_size) VALUES($1,$2,$2,10) ON CONFLICT (user_id) DO NOTHING",
      [inserted.rows[0].id, STARTING_BANKROLL],
    );
  }
}
