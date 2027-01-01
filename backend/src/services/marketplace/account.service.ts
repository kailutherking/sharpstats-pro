import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { pool } from "../../db/pool";
import { AppError } from "../../middleware/errors";
import { forgetDevice, hashDevice } from "../../middleware/profile";
import type { ProfileUser } from "../../types";
import { appUrl, emailConfigured, sendEmail } from "./email.service";
import { policies, premiumOpen, registrationOpen } from "./launch";
import { paymentsState } from "./settings.service";

/** Optional accounts: an email and password added to a browser's existing profile, so nothing is lost on sign-up. */

const SESSION_DAYS = 30;
const COST = { N: 2 ** 15, r: 8, p: 3 };
const newToken = () => randomBytes(32).toString("base64url");
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

function derive(password: string, salt: Buffer, cost: { N: number; r: number; p: number }): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 32, { ...cost, maxmem: 128 * 1024 * 1024 }, (error, key) => { if (error) { reject(error); } else { resolve(key); } });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, COST);
  return ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64"), key.toString("base64")].join("$");
}

/** False for other formats too: hashes from before 3.0.0 need a password reset. */
export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const [scheme, N, r, p, salt, hash] = (stored ?? "").split("$");
  if (scheme !== "scrypt" || !salt || !hash) {
    // Same work as a real check, so timing doesn't reveal which emails have accounts.
    await derive(password, Buffer.alloc(16), COST);
    return false;
  }
  const expected = Buffer.from(hash, "base64");
  const actual = await derive(password, Buffer.from(salt, "base64"), { N: Number(N), r: Number(r), p: Number(p) });
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

async function startSession(userId: number): Promise<string> {
  const token = newToken();
  await pool.query("INSERT INTO account_sessions(token_hash, user_id, expires_at) VALUES($1,$2,NOW() + make_interval(days => $3))", [hashDevice(token), userId, SESSION_DAYS]);
  return token;
}

async function emailLink(userId: number, email: string, purpose: "verify" | "reset"): Promise<boolean> {
  if (!emailConfigured()) { return false; }
  const token = newToken();
  await pool.query("DELETE FROM account_tokens WHERE user_id=$1 AND purpose=$2", [userId, purpose]);
  await pool.query("INSERT INTO account_tokens(token_hash, user_id, purpose, expires_at) VALUES($1,$2,$3,NOW() + make_interval(hours => $4))", [hashDevice(token), userId, purpose, purpose === "reset" ? 1 : 48]);
  // The token sits in the fragment, so it never reaches server logs or Referer headers.
  const link = `${appUrl()}/account#${purpose}=${token}`;
  return purpose === "reset"
    ? sendEmail(email, "Reset your SharpStats password", `Open this link within an hour to choose a new password:\n\n${link}\n\nIf you didn't ask for this, ignore this email.`)
    : sendEmail(email, "Confirm your SharpStats email", `Open this link to confirm your email address:\n\n${link}\n\nIf you didn't create a SharpStats account, ignore this email.`);
}

export async function register(user: ProfileUser, input: { email: string; password: string }): Promise<{ token: string; verificationSent: boolean }> {
  if (!registrationOpen()) { throw new AppError("Sign-up isn't open yet. You can keep using SharpStats without an account.", 503); }
  if (user.account) { throw new AppError("You're already signed in.", 409); }
  const email = normalizeEmail(input.email);
  const passwordHash = await hashPassword(input.password);
  // The device ID stops identifying this profile, so signing out really ends access.
  const updated = await pool.query(
    `UPDATE users SET email=$2, password_hash=$3, age_confirmed_at=NOW(), device_hash=NULL
     WHERE id=$1 AND device_hash=$4 AND NOT EXISTS (SELECT 1 FROM users WHERE email=$2)`, [user.id, email, passwordHash, user.deviceHash],
  ).catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "23505") { return { rowCount: 0 }; }
    throw error;
  });
  if (!updated.rowCount) { throw new AppError("That email can't be used for a new account. Sign in, or reset the password.", 409); }
  forgetDevice(user.deviceHash);
  return { token: await startSession(user.id), verificationSent: await emailLink(user.id, email, "verify") };
}

export async function login(input: { email: string; password: string }): Promise<{ token: string }> {
  const result = await pool.query<{ id: number; password_hash: string | null }>("SELECT id, password_hash FROM users WHERE email=$1", [normalizeEmail(input.email)]);
  const row = result.rows[0];
  const valid = await verifyPassword(input.password, row?.password_hash ?? null);
  if (!row || !valid) { throw new AppError("That email and password don't match.", 401); }
  await pool.query("DELETE FROM account_sessions WHERE expires_at < NOW()");
  return { token: await startSession(row.id) };
}

export async function logout(token: string): Promise<void> {
  await pool.query("DELETE FROM account_sessions WHERE token_hash=$1", [hashDevice(token)]);
}

export async function changePassword(userId: number, current: string, next: string): Promise<{ token: string }> {
  const result = await pool.query<{ password_hash: string | null }>("SELECT password_hash FROM users WHERE id=$1", [userId]);
  if (!await verifyPassword(current, result.rows[0]?.password_hash ?? null)) { throw new AppError("Your current password isn't right.", 403); }
  return replacePassword(userId, next);
}

/** Every other session ends, in case the old password was known to someone else. */
async function replacePassword(userId: number, password: string): Promise<{ token: string }> {
  const updated = await pool.query<{ email: string | null }>("UPDATE users SET password_hash=$2 WHERE id=$1 RETURNING email", [userId, await hashPassword(password)]);
  await pool.query("DELETE FROM account_sessions WHERE user_id=$1", [userId]);
  const email = updated.rows[0]?.email;
  if (email) { void sendEmail(email, "Your SharpStats password was changed", `Your password was just changed and every other device was signed out.\n\nIf this wasn't you, choose a new password now: ${appUrl()}/account`); }
  return { token: await startSession(userId) };
}

async function consumeToken(token: string, purpose: "verify" | "reset"): Promise<number> {
  const result = await pool.query<{ user_id: number }>("DELETE FROM account_tokens WHERE token_hash=$1 AND purpose=$2 AND expires_at > NOW() RETURNING user_id", [hashDevice(token), purpose]);
  const userId = result.rows[0]?.user_id;
  if (!userId) { throw new AppError("This link has expired or was already used. Ask for a new one.", 410); }
  // Either link proves the person controls the inbox.
  await pool.query("UPDATE users SET email_verified_at=COALESCE(email_verified_at, NOW()) WHERE id=$1", [userId]);
  return userId;
}

export async function verifyEmail(token: string): Promise<void> { await consumeToken(token, "verify"); }
export async function resetPassword(token: string, password: string): Promise<{ token: string }> { return replacePassword(await consumeToken(token, "reset"), password); }

export async function resendVerification(userId: number): Promise<boolean> {
  const result = await pool.query<{ email: string }>("SELECT email FROM users WHERE id=$1 AND email_verified_at IS NULL", [userId]);
  return result.rows[0] ? emailLink(userId, result.rows[0].email, "verify") : false;
}

/** Says nothing about whether the account exists. */
export async function requestReset(email: string): Promise<void> {
  if (!emailConfigured()) { throw new AppError("Password reset by email isn't available yet. Contact support.", 503); }
  const result = await pool.query<{ id: number; email: string }>("SELECT id, email FROM users WHERE email=$1", [normalizeEmail(email)]);
  const row = result.rows[0];
  if (row) { void emailLink(row.id, row.email, "reset").catch((error: unknown) => console.warn("Reset email failed", error instanceof Error ? error.message : error)); }
}

export async function accountStatus(user: ProfileUser) {
  const features = { payments: paymentsState(), email: emailConfigured(), premium: premiumOpen(), registration: registrationOpen(), policies: policies() };
  if (!user.account) { return { signedIn: false as const, features }; }
  const result = await pool.query<{ email: string; email_verified_at: Date | null; restricted_reason: string | null; restricted_at: Date | null }>("SELECT email, email_verified_at, restricted_at, restricted_reason FROM users WHERE id=$1", [user.id]);
  const row = result.rows[0];
  return { signedIn: true as const, email: row?.email ?? "", emailVerified: Boolean(row?.email_verified_at), isAdmin: user.role === "admin", restricted: row?.restricted_at ? row.restricted_reason ?? "Restricted by a moderator" : null, features };
}

/** Deleting a profile can't be used to walk away from paying subscribers or to orphan a live subscription. */
export async function assertDeletable(userId: number): Promise<void> {
  const result = await pool.query<{ paying: string; paid: string }>(
    `SELECT COUNT(*) FILTER (WHERE subscriber_id=$1) AS paying, COUNT(*) FILTER (WHERE creator_id=$1) AS paid
     FROM creator_subscriptions WHERE (subscriber_id=$1 OR creator_id=$1) AND status IN ('active','trialing','past_due')`, [userId]);
  if (Number(result.rows[0]?.paying)) { throw new AppError("Cancel your creator subscriptions and wait for them to end before deleting your data.", 409); }
  if (Number(result.rows[0]?.paid)) { throw new AppError("You have active subscribers. Contact support to close your creator account first.", 409); }
}
