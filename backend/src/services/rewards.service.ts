import type { NextFunction, Request, Response } from "express";
import type { PoolClient } from "pg";
import { pool } from "../db/pool";
import type { ProfileRequest } from "../types";
import { syncBankroll } from "./bets";
import { bankrollOverview } from "./simBetting.service";
import { publishToUser } from "./social/realtime.service";

/**
 * Simulated bankroll economy: users earn virtual bankroll (never real money, never withdrawable)
 * for research activity. Rewards are granted on the server when a signed-in user actually loads
 * the real data (a live game feed, a player profile, the odds board...), so they can't be claimed
 * from the client. Daily caps, one reward per item per day and a per-user lock stop farming.
 */

export const REWARD_TIME_ZONE = "America/New_York";

export type RewardKind =
  | "daily_login" | "live_game" | "stats_view" | "injury_view" | "odds_view"
  | "player_research" | "prop_research" | "market_tool" | "follow";

export interface RewardRule {
  label: string;
  amount: number;
  /** Paid rewards per day. Further activity is still recorded (amount 0) so missions can count it. */
  maxPerDay: number;
  /** Pays once per item for the account's lifetime (follows: unfollowing and re-following pays nothing). */
  oncePerRef?: boolean;
}

export const REWARD_RULES: Record<RewardKind, RewardRule> = {
  daily_login: { label: "Daily visit", amount: 50, maxPerDay: 1 },
  live_game: { label: "Live game viewed", amount: 100, maxPerDay: 5 },
  stats_view: { label: "Stats page viewed", amount: 25, maxPerDay: 1 },
  injury_view: { label: "Injury report viewed", amount: 25, maxPerDay: 1 },
  odds_view: { label: "Odds screen used", amount: 25, maxPerDay: 1 },
  player_research: { label: "Player research viewed", amount: 25, maxPerDay: 1 },
  prop_research: { label: "Prop research viewed", amount: 25, maxPerDay: 1 },
  market_tool: { label: "Market tools used", amount: 25, maxPerDay: 1 },
  follow: { label: "Followed a team or player", amount: 10, maxPerDay: 5, oncePerRef: true },
};

export interface Mission { key: string; title: string; description: string; kind: RewardKind; target: number; reward: number }

/** Daily research missions. Progress counts distinct items (games, props) viewed today. */
export const MISSIONS: Mission[] = [
  { key: "live_games_3", title: "View 3 live games", description: "Open three of today's games in Live games.", kind: "live_game", target: 3, reward: 75 },
  { key: "props_2", title: "Research 2 player props", description: "Open the live tracker for two different player props.", kind: "prop_research", target: 2, reward: 50 },
  { key: "injury_visit", title: "Visit the Injury Report", description: "Check today's injury report.", kind: "injury_view", target: 1, reward: 25 },
  { key: "odds_check", title: "Check the Odds Screen", description: "Load the odds board for any league.", kind: "odds_view", target: 1, reward: 25 },
];

export interface RewardAward { kind: RewardKind | "mission"; label: string; amount: number }

const dayFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: REWARD_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
/** The reward day (YYYY-MM-DD) in US Eastern time, when most of the slate is played. */
export const rewardDay = (at = new Date()) => dayFormatter.format(at);

/** Next midnight in the reward time zone. */
export function nextReset(at = new Date()): string {
  const [year, month, day] = rewardDay(at).split("-").map(Number) as [number, number, number];
  // Find the UTC instant whose Eastern date rolls over; Eastern is UTC-4 or UTC-5.
  for (const offset of [4, 5]) {
    const candidate = new Date(Date.UTC(year, month - 1, day + 1, offset));
    if (rewardDay(candidate) !== rewardDay(at) && rewardDay(new Date(candidate.getTime() - 60_000)) === rewardDay(at)) return candidate.toISOString();
  }
  return new Date(Date.UTC(year, month - 1, day + 1, 5)).toISOString();
}

/**
 * Pure payout decision, kept separate for testing: how much a newly recorded activity pays given
 * how many paid rewards of the same kind the user already has today (and ever, for this item).
 */
export function payoutFor(rule: RewardRule, paidToday: number, paidForRefEver: number): number {
  if (paidToday >= rule.maxPerDay) return 0;
  if (rule.oncePerRef && paidForRefEver > 0) return 0;
  return rule.amount;
}

export function missionProgress(mission: Mission, distinctToday: number) {
  return { progress: Math.min(mission.target, distinctToday), completed: distinctToday >= mission.target };
}

/** Recently recorded activity, so polling (live games refresh every 15 s) doesn't hit the database. */
const seen = new Map<string, number>();
const SEEN_LIMIT = 20_000;
function alreadySeen(key: string): boolean {
  if (seen.has(key)) return true;
  if (seen.size >= SEEN_LIMIT) seen.delete(seen.keys().next().value!);
  seen.set(key, Date.now());
  return false;
}
/** Forgets cached activity (all, or one user's after a bankroll reset) so it can be recorded again. */
export function resetRewardCache(userId?: number) {
  if (userId === undefined) { seen.clear(); return; }
  for (const key of seen.keys()) if (key.startsWith(`${userId}|`)) seen.delete(key);
}

const LOCK_NAMESPACE = 7_340_113;

async function credit(client: PoolClient, userId: number, amount: number, note: string): Promise<void> {
  await syncBankroll(client, userId);
  const overview = await bankrollOverview(userId, client);
  await client.query(
    "INSERT INTO bankroll_transactions(user_id, kind, amount, balance_after, note) VALUES($1,'reward',$2,$3,$4)",
    [userId, amount, overview.available, `Reward: ${note}`.slice(0, 240)],
  );
}

/**
 * Records one research activity and pays its reward (and any mission it completes).
 * Returns what was awarded, or null when this activity was already counted today.
 */
export async function recordActivity(userId: number, kind: RewardKind, ref: string, details: { league?: string | null; label?: string } = {}): Promise<RewardAward[] | null> {
  const rule = REWARD_RULES[kind];
  const day = rewardDay();
  const cleanRef = ref.trim().slice(0, 160);
  if (alreadySeen(`${userId}|${kind}|${day}|${cleanRef}`)) return null;
  const label = (details.label?.trim() || rule.label).slice(0, 200);
  const client = await pool.connect();
  const awards: RewardAward[] = [];
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1, $2)", [LOCK_NAMESPACE, userId]);
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO bankroll_rewards(user_id, kind, ref, league, label, amount, reward_day)
       VALUES($1,$2,$3,$4,$5,0,$6) ON CONFLICT (user_id, kind, reward_day, ref) DO NOTHING RETURNING id`,
      [userId, kind, cleanRef, details.league ?? null, label, day],
    );
    if (!inserted.rows[0]) { await client.query("COMMIT"); return null; }
    const counts = await client.query<{ today: string; ever: string }>(
      `SELECT COUNT(*) FILTER (WHERE reward_day=$3 AND amount > 0) AS today,
              COUNT(*) FILTER (WHERE ref=$4 AND amount > 0) AS ever
       FROM bankroll_rewards WHERE user_id=$1 AND kind=$2`,
      [userId, kind, day, cleanRef],
    );
    const amount = payoutFor(rule, Number(counts.rows[0]!.today), Number(counts.rows[0]!.ever));
    if (amount > 0) {
      await client.query("UPDATE bankroll_rewards SET amount=$2 WHERE id=$1", [inserted.rows[0].id, amount]);
      await credit(client, userId, amount, label);
      awards.push({ kind, label, amount });
    }
    for (const mission of MISSIONS.filter((item) => item.kind === kind)) {
      const distinct = await client.query<{ n: string }>(
        "SELECT COUNT(DISTINCT ref) AS n FROM bankroll_rewards WHERE user_id=$1 AND kind=$2 AND reward_day=$3", [userId, kind, day],
      );
      if (!missionProgress(mission, Number(distinct.rows[0]!.n)).completed) continue;
      const done = await client.query(
        `INSERT INTO bankroll_rewards(user_id, kind, ref, label, amount, reward_day) VALUES($1,'mission',$2,$3,$4,$5)
         ON CONFLICT (user_id, kind, reward_day, ref) DO NOTHING RETURNING id`,
        [userId, mission.key, `Mission: ${mission.title}`, mission.reward, day],
      );
      if (!done.rows[0]) continue;
      await credit(client, userId, mission.reward, `Mission: ${mission.title}`);
      awards.push({ kind: "mission", label: `Mission complete: ${mission.title}`, amount: mission.reward });
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    seen.delete(`${userId}|${kind}|${day}|${cleanRef}`);
    throw error;
  } finally {
    client.release();
  }
  if (awards.length) {
    const overview = await bankrollOverview(userId);
    publishToUser(userId, "reward", { awards, bankroll: overview });
  }
  return awards;
}

/** Fire-and-forget activity recording; a reward failure never fails the research request itself. */
export function track(userId: number | undefined, kind: RewardKind, ref: string, details?: { league?: string | null; label?: string }): void {
  if (!userId) return;
  recordActivity(userId, kind, ref, details).catch((error) => console.error(`Could not record ${kind} reward`, error));
}

/**
 * Express middleware: records an activity after the route responds successfully.
 * `describe` returns the item (and league) the user looked at, or null to skip.
 */
export function rewardOn(kind: RewardKind, describe: (req: Request) => { ref: string; league?: string | null } | null = () => ({ ref: "" })) {
  return (req: Request, res: Response, next: NextFunction) => {
    res.on("finish", () => {
      if (res.statusCode !== 200) return;
      const item = describe(req);
      if (item) track((req as ProfileRequest).user?.id, kind, item.ref, { league: item.league });
    });
    next();
  };
}

export async function rewardsSummary(userId: number) {
  const day = rewardDay();
  // A new profile starts at exactly $500 and $0 rewards; the daily visit reward begins the next day.
  const created = await pool.query<{ created_at: Date }>("SELECT created_at FROM users WHERE id=$1", [userId]);
  const firstDay = created.rows[0] ? rewardDay(created.rows[0].created_at) === day : false;
  if (!firstDay) await recordActivity(userId, "daily_login", "login").catch((error) => console.error("Could not record daily visit reward", error));
  const [rows, history, totals, bankroll] = await Promise.all([
    pool.query<{ kind: string; ref: string; amount: string }>("SELECT kind, ref, amount FROM bankroll_rewards WHERE user_id=$1 AND reward_day=$2", [userId, day]),
    pool.query<{ id: string; kind: string; label: string; league: string | null; amount: string; created_at: Date }>(
      "SELECT id, kind, label, league, amount, created_at FROM bankroll_rewards WHERE user_id=$1 AND amount > 0 ORDER BY created_at DESC, id DESC LIMIT 30", [userId],
    ),
    pool.query<{ lifetime: string; count: string }>("SELECT COALESCE(SUM(amount),0) AS lifetime, COUNT(*) FILTER (WHERE amount > 0) AS count FROM bankroll_rewards WHERE user_id=$1", [userId]),
    bankrollOverview(userId),
  ]);
  const today = rows.rows;
  const activities = (Object.entries(REWARD_RULES) as Array<[RewardKind, RewardRule]>).map(([kind, rule]) => {
    const mine = today.filter((row) => row.kind === kind);
    const paid = mine.filter((row) => Number(row.amount) > 0);
    return {
      kind, label: rule.label, amount: rule.amount, maxPerDay: rule.maxPerDay, maxDaily: rule.amount * rule.maxPerDay,
      rewardsToday: paid.length, earnedToday: paid.reduce((sum, row) => sum + Number(row.amount), 0), activityToday: mine.length,
    };
  });
  const missions = MISSIONS.map((mission) => {
    const distinct = new Set(today.filter((row) => row.kind === mission.kind).map((row) => row.ref)).size;
    const claimed = today.some((row) => row.kind === "mission" && row.ref === mission.key);
    return { ...mission, ...missionProgress(mission, distinct), completed: claimed || missionProgress(mission, distinct).completed };
  });
  return {
    day,
    timeZone: REWARD_TIME_ZONE,
    resetsAt: nextReset(),
    earnedToday: today.reduce((sum, row) => sum + Number(row.amount), 0),
    lifetimeEarned: Number(totals.rows[0]!.lifetime),
    lifetimeRewards: Number(totals.rows[0]!.count),
    activities,
    missions,
    history: history.rows.map((row) => ({ id: row.id, kind: row.kind, label: row.label, league: row.league, amount: Number(row.amount), createdAt: row.created_at.toISOString() })),
    bankroll,
  };
}
