import { createHash } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { ipKeyGenerator } from "express-rate-limit";
import { AppError } from "./errors";
import { pool } from "../db/pool";
import { STARTING_BANKROLL } from "../services/bets";
import type { ProfileRequest, ProfileUser } from "../types";

/**
 * Anonymous local profiles, with optional accounts. Research needs no sign-in: the browser generates a random device ID on
 * first visit, keeps it in localStorage and sends it as `X-SharpStats-Device`. The first request from a
 * new ID creates its profile ($500 bankroll); later requests resolve it. Only a SHA-256 hash of the ID
 * is stored, and the ID never leaves that browser except in these requests.
 *
 * Adding an email and password turns the profile into an account. The device ID stops working for it,
 * and requests identify it with `Authorization: Bearer <session>` instead. Payments, creator tools and
 * administration need that session (requireAccount, requireAdmin).
 */
export const DEVICE_HEADER = "x-sharpstats-device";
const DEVICE_ID = /^[A-Za-z0-9_-]{22,64}$/;

export const hashDevice = (deviceId: string) => createHash("sha256").update(deviceId).digest("hex");
export const isDeviceId = (value: unknown): value is string => typeof value === "string" && DEVICE_ID.test(value);

/** Resolved profiles, so hot paths (live games poll every 15 s) skip the lookup. */
const known = new Map<string, { id: number; username: string }>();
const KNOWN_LIMIT = 50_000;
export function forgetDevice(hash: string) { known.delete(hash); }

/** New profiles per client IP per hour, so a script can't fill the database with empty profiles. */
const CREATE_LIMIT = 30;
const created = new Map<string, { count: number; resetAt: number }>();
export function allowCreate(ip: string, now = Date.now()): boolean {
  const entry = created.get(ip);
  if (!entry || entry.resetAt <= now) {
    if (created.size > 10_000) { created.clear(); }
    created.set(ip, { count: 1, resetAt: now + 60 * 60 * 1000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= CREATE_LIMIT;
}

async function resolveProfile(hash: string, ip: string): Promise<{ id: number; username: string } | null> {
  const cached = known.get(hash);
  if (cached) { return cached; }
  const existing = await pool.query<{ id: number; username: string }>("SELECT id, username FROM users WHERE device_hash=$1", [hash]);
  let profile = existing.rows[0] ?? null;
  if (!profile) {
    // One IPv6 connection owns a whole subnet of addresses, so the subnet is what gets counted.
    if (!allowCreate(ipKeyGenerator(ip))) { return null; }
    // ON CONFLICT covers two first requests from the same new device arriving together.
    const inserted = await pool.query<{ id: number; username: string }>(
      `INSERT INTO users(username, device_hash) VALUES($1, $2)
       ON CONFLICT (device_hash) WHERE device_hash IS NOT NULL DO UPDATE SET device_hash = EXCLUDED.device_hash RETURNING id, username`,
      [`Researcher ${hash.slice(0, 4).toUpperCase()}`, hash],
    );
    profile = inserted.rows[0]!;
    await pool.query(
      "INSERT INTO bankroll(user_id, starting_bankroll, current_bankroll, unit_size) VALUES($1,$2,$2,10) ON CONFLICT (user_id) DO NOTHING",
      [profile.id, STARTING_BANKROLL],
    );
  }
  if (known.size >= KNOWN_LIMIT) { known.clear(); }
  known.set(hash, profile);
  return profile;
}

/** Reads the profile installed by requireProfile before a protected handler runs. */
export function profileUser(req: ProfileRequest): ProfileUser {
  if (!req.user) { throw new Error("Profile middleware did not attach a user"); }
  return req.user;
}

async function sessionUser(token: string): Promise<ProfileUser | null> {
  const result = await pool.query<{ id: number; username: string; role: "user" | "admin" }>(
    "SELECT u.id, u.username, u.role FROM account_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at > NOW()", [hashDevice(token)]);
  const row = result.rows[0];
  return row ? { id: row.id, username: row.username, role: row.role, account: true, deviceHash: "" } : null;
}

export const bearerToken = (req: Request) => /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.header("authorization") ?? "")?.[1] ?? null;

export function requireAccount(req: ProfileRequest, _res: Response, next: NextFunction): void {
  next(profileUser(req).account ? undefined : new AppError("Sign in to your SharpStats account to do that.", 401));
}

export function requireAdmin(req: ProfileRequest, _res: Response, next: NextFunction): void {
  const user = profileUser(req);
  // 404 rather than 403: the admin API doesn't announce itself.
  next(user.account && user.role === "admin" ? undefined : new AppError("Route not found", 404));
}

/** Blocks publishing, commenting and following for accounts a moderator has restricted. */
export async function requireUnrestricted(req: ProfileRequest, _res: Response, next: NextFunction): Promise<void> {
  const result = await pool.query("SELECT 1 FROM users WHERE id=$1 AND restricted_at IS NOT NULL", [profileUser(req).id]);
  next(result.rowCount ? new AppError("This account is restricted from posting. Contact support to appeal.", 403) : undefined);
}

/** Attaches the account (session token) or the anonymous profile for this browser (created on first use) as `req.user`. */
export async function requireProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (req.header("authorization")) {
    try {
      const token = bearerToken(req);
      const user = token ? await sessionUser(token) : null;
      if (!user) { res.status(401).json({ error: "Your session has ended. Sign in again." }); return; }
      (req as ProfileRequest).user = user;
      next();
    } catch (error) { next(error); }
    return;
  }
  const deviceId = req.header(DEVICE_HEADER);
  if (!isDeviceId(deviceId)) {
    res.status(400).json({ error: "Missing or invalid X-SharpStats-Device header (a random 22-64 character ID kept by the browser)." });
    return;
  }
  try {
    const hash = hashDevice(deviceId);
    const profile = await resolveProfile(hash, req.ip ?? "unknown");
    if (!profile) {
      res.status(429).json({ error: "Too many new profiles from this network. Try again later." });
      return;
    }
    (req as ProfileRequest).user = { id: profile.id, username: profile.username, deviceHash: hash, account: false, role: "user" };
    next();
  } catch (error) {
    next(error);
  }
}
