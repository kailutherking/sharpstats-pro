import { pool } from "../../db/pool";
import { AppError } from "../../middleware/errors";
import { notify } from "../social/notification.service";
import { emailConfigured } from "./email.service";

/** What this server has opened to the public. Everything here is closed unless the environment opens it. */

/** Premium Picks as a whole. Separate from payments, so neither switch can open the other. */
export const premiumOpen = () => process.env.PREMIUM_PICKS_ENABLED === "true";

/** Sign-up needs working password recovery. ACCOUNTS_WITHOUT_EMAIL is for local development and tests. */
export const registrationOpen = () => emailConfigured() || process.env.ACCOUNTS_WITHOUT_EMAIL === "true";

export function requirePremium(): void {
  if (!premiumOpen()) { throw new AppError("Premium Picks are coming soon.", 503); }
}

const httpsLink = (value: string | undefined) => (value?.startsWith("https://") ? value : null);
/** Published by the operator. Null until they exist, so the app never links to a policy nobody wrote. */
export const policies = () => ({ terms: httpsLink(process.env.TERMS_URL), privacy: httpsLink(process.env.PRIVACY_URL), supportEmail: process.env.SUPPORT_EMAIL ?? null });

export async function premiumInterest(userId: number): Promise<boolean> {
  return Boolean((await pool.query("SELECT 1 FROM premium_interest WHERE user_id=$1", [userId])).rowCount);
}

export async function setPremiumInterest(userId: number, interested: boolean): Promise<boolean> {
  await pool.query(interested ? "INSERT INTO premium_interest(user_id) VALUES($1) ON CONFLICT DO NOTHING" : "DELETE FROM premium_interest WHERE user_id=$1", [userId]);
  return interested;
}

/** Tells everyone on the list once, when a server starts with Premium Picks open. */
export async function announcePremium(): Promise<number> {
  if (!premiumOpen()) { return 0; }
  const waiting = await pool.query<{ user_id: number }>("SELECT user_id FROM premium_interest");
  await notify(waiting.rows.map((row) => ({ userId: row.user_id, type: "premium_pick" as const, title: "Premium Picks are open", body: "Creators can now publish premium picks.", link: { page: "Premium Picks" }, dedupeKey: "premium-open" })));
  await pool.query("DELETE FROM premium_interest WHERE user_id = ANY($1::int[])", [waiting.rows.map((row) => row.user_id)]);
  return waiting.rows.length;
}
