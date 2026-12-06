import type { NextFunction, Request, Response } from "express";
import type { PoolClient } from "pg";
import { pool } from "../db/pool";
import type { ProfileRequest } from "../types";
import { syncBankroll } from "./bets";
import { bankrollOverview } from "./simBetting.service";
import { evaluateUser, levelFor, nextRankFor } from "./social/gamification.service";
import { recordResearchDay } from "./social/profile.service";
import { publishToUser } from "./social/realtime.service";

/**
 * Research progression. Research actions (reviewing a live game, the injury report, line movement,
 * sportsbook prices, team trends, props...) earn research credits for the Research Bankroll: a virtual
 * balance, never real money, never withdrawable. They also count toward daily research objectives, the
 * research streak, research XP and badges (see social/gamification.service.ts).
 *
 * Credits are granted on the server when the user's profile actually loads the real data, so they
 * can't be claimed from the client. Daily caps, one credit per item per day and a per-user lock stop
 * farming.
 */

export const REWARD_TIME_ZONE = "America/New_York";

export type RewardKind =
  | "daily_login" | "live_game" | "stats_view" | "injury_view" | "odds_view"
  | "player_research" | "prop_research" | "market_tool" | "follow"
  | "line_movement" | "book_compare" | "team_research";

/** Kinds that are research (everything but the daily check-in); they build the streak and research XP. */
export const isResearchKind = (kind: string) => kind !== "daily_login" && kind !== "mission" && kind !== "streak";

export interface RewardRule {
  label: string;
  amount: number;
  /** Paid rewards per day. Further activity is still recorded (amount 0) so missions can count it. */
  maxPerDay: number;
  /** Pays once per item for the account's lifetime (follows: unfollowing and re-following pays nothing). */
  oncePerRef?: boolean;
}

/** Labels name the research action, so the research log reads as a record of work done. */
export const REWARD_RULES: Record<RewardKind, RewardRule> = {
  daily_login: { label: "Daily check-in", amount: 50, maxPerDay: 1 },
  live_game: { label: "Live game review", amount: 100, maxPerDay: 5 },
  stats_view: { label: "League stats review", amount: 25, maxPerDay: 1 },
  injury_view: { label: "Injury report review", amount: 25, maxPerDay: 1 },
  odds_view: { label: "Odds board check", amount: 25, maxPerDay: 1 },
  player_research: { label: "Player research", amount: 25, maxPerDay: 1 },
  prop_research: { label: "Prop research", amount: 25, maxPerDay: 1 },
  market_tool: { label: "Market scan (+EV, arbitrage, Market lab)", amount: 25, maxPerDay: 1 },
  follow: { label: "Watchlist addition", amount: 10, maxPerDay: 5, oncePerRef: true },
  line_movement: { label: "Line movement analysis", amount: 25, maxPerDay: 1 },
  book_compare: { label: "Sportsbook price comparison", amount: 25, maxPerDay: 1 },
  team_research: { label: "Team trend review", amount: 25, maxPerDay: 1 },
};

export interface Objective { key: string; title: string; description: string; kind: RewardKind; target: number; reward: number }

/**
 * Daily research objectives: the workflow of a pre-game research session. Progress counts distinct
 * items (games, teams, props) researched today. Completing all six adds a session bonus.
 */
export const OBJECTIVES: Array<Objective> = [
  { key: "injury_review", title: "Review the injury report", description: "Check who's out and how much it moves each team.", kind: "injury_view", target: 1, reward: 25 },
  { key: "line_movement", title: "Analyze line movement", description: "Open Line movement, or a market's price history, on the Odds screen.", kind: "line_movement", target: 1, reward: 25 },
  { key: "book_compare_3", title: "Compare sportsbook prices on 3 games", description: "Open a game on the Odds screen to see every book's price side by side.", kind: "book_compare", target: 3, reward: 50 },
  { key: "team_trends_2", title: "Review 2 teams' trends", description: "Open two team pages in Stats: form, splits and betting trends.", kind: "team_research", target: 2, reward: 25 },
  { key: "live_games_3", title: "Review 3 live games", description: "Open three of today's games in Live games.", kind: "live_game", target: 3, reward: 75 },
  { key: "props_2", title: "Research 2 player props", description: "Open a prop's price history or live tracker for two different players.", kind: "prop_research", target: 2, reward: 50 },
];
export const SESSION_BONUS = { key: "full_session", title: "Research session complete", reward: 100 };

/** Research-streak milestones and their credit bonus. */
export const STREAK_BONUSES: Record<number, number> = { 3: 50, 7: 100, 14: 150, 30: 300, 60: 500, 100: 1000 };

export interface RewardAward { kind: RewardKind | "mission" | "streak"; label: string; amount: number }

const dayFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: REWARD_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
/** The reward day (YYYY-MM-DD) in US Eastern time, when most of the slate is played. */
export const rewardDay = (at = new Date()) => dayFormatter.format(at);

/** Next midnight in the reward time zone. */
export function nextReset(at = new Date()): string {
  const [year, month, day] = rewardDay(at).split("-").map(Number) as [number, number, number];
  // Find the UTC instant whose Eastern date rolls over; Eastern is UTC-4 or UTC-5.
  for (const offset of [4, 5]) {
    const candidate = new Date(Date.UTC(year, month - 1, day + 1, offset));
    if (rewardDay(candidate) !== rewardDay(at) && rewardDay(new Date(candidate.getTime() - 60_000)) === rewardDay(at)) { return candidate.toISOString(); }
  }
  return new Date(Date.UTC(year, month - 1, day + 1, 5)).toISOString();
}

/**
 * Pure payout decision, kept separate for testing: how much a newly recorded activity pays given
 * how many paid rewards of the same kind the user already has today (and ever, for this item).
 */
export function payoutFor(rule: RewardRule, paidToday: number, paidForRefEver: number): number {
  if (paidToday >= rule.maxPerDay) { return 0; }
  if (rule.oncePerRef && paidForRefEver > 0) { return 0; }
  return rule.amount;
}

export function objectiveProgress(objective: Pick<Objective, "target">, distinctToday: number) {
  return { progress: Math.min(objective.target, distinctToday), completed: distinctToday >= objective.target };
}

/** Consecutive research days ending today or yesterday (a streak survives until today's research). */
export function streakFrom(days: Array<string>, today: string): number {
  const set = new Set(days);
  const step = (day: string) => rewardDay(new Date(Date.parse(`${day}T12:00:00Z`) - 86_400_000));
  let cursor = set.has(today) ? today : step(today);
  let count = 0;
  while (set.has(cursor)) { count += 1; cursor = step(cursor); }
  return count;
}

/** Recently recorded activity, so polling (live games refresh every 15 s) doesn't hit the database. */
const seen = new Map<string, number>();
const SEEN_LIMIT = 20_000;
function alreadySeen(key: string): boolean {
  if (seen.has(key)) { return true; }
  if (seen.size >= SEEN_LIMIT) { seen.delete(seen.keys().next().value!); }
  seen.set(key, Date.now());
  return false;
}
/** Forgets cached activity (all, or one user's after a bankroll reset) so it can be recorded again. */
export function resetRewardCache(userId?: number) {
  if (userId === undefined) { seen.clear(); return; }
  for (const key of seen.keys()) { if (key.startsWith(`${userId}|`)) { seen.delete(key); } }
}

const LOCK_NAMESPACE = 7_340_113;

async function credit(client: PoolClient, userId: number, amount: number, note: string): Promise<void> {
  await syncBankroll(client, userId);
  const overview = await bankrollOverview(userId, client);
  await client.query(
    "INSERT INTO bankroll_transactions(user_id, kind, amount, balance_after, note) VALUES($1,'reward',$2,$3,$4)",
    [userId, amount, overview.available, `Research credit: ${note}`.slice(0, 240)],
  );
}

/** Pays a one-off bonus row (objective, session, streak) once per day per key. */
async function bonus(client: PoolClient, userId: number, kind: "mission" | "streak", key: string, label: string, amount: number, day: string): Promise<boolean> {
  const done = await client.query(
    `INSERT INTO bankroll_rewards(user_id, kind, ref, label, amount, reward_day) VALUES($1,$2,$3,$4,$5,$6)
     ON CONFLICT (user_id, kind, reward_day, ref) DO NOTHING RETURNING id`,
    [userId, kind, key, label, amount, day],
  );
  if (!done.rows[0]) { return false; }
  await credit(client, userId, amount, label);
  return true;
}

/**
 * Records one research activity and pays its reward (and any mission it completes).
 * Returns what was awarded, or null when this activity was already counted today.
 */
export async function recordActivity(userId: number, kind: RewardKind, ref: string, details: { league?: string | null; label?: string } = {}): Promise<Array<RewardAward> | null> {
  const rule = REWARD_RULES[kind];
  const day = rewardDay();
  const cleanRef = ref.trim().slice(0, 160);
  if (alreadySeen(`${userId}|${kind}|${day}|${cleanRef}`)) { return null; }
  const label = (details.label?.trim() || rule.label).slice(0, 200);
  const client = await pool.connect();
  const awards: Array<RewardAward> = [];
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
    const amount = payoutFor(rule, Number(counts.rows[0].today), Number(counts.rows[0].ever));
    if (amount > 0) {
      await client.query("UPDATE bankroll_rewards SET amount=$2 WHERE id=$1", [inserted.rows[0].id, amount]);
      await credit(client, userId, amount, label);
      awards.push({ kind, label, amount });
    }
    if (OBJECTIVES.some((item) => item.kind === kind)) {
      const distinct = await client.query<{ kind: string; n: string }>(
        "SELECT kind, COUNT(DISTINCT ref) AS n FROM bankroll_rewards WHERE user_id=$1 AND reward_day=$2 GROUP BY kind", [userId, day],
      );
      const counts = new Map(distinct.rows.map((row) => [row.kind, Number(row.n)]));
      for (const objective of OBJECTIVES.filter((item) => item.kind === kind)) {
        if (!objectiveProgress(objective, counts.get(kind) ?? 0).completed) { continue; }
        if (await bonus(client, userId, "mission", objective.key, `Objective: ${objective.title}`, objective.reward, day)) {
          awards.push({ kind: "mission", label: `Objective complete: ${objective.title}`, amount: objective.reward });
        }
      }
      // Every objective done today: the research session is complete.
      if (OBJECTIVES.every((objective) => objectiveProgress(objective, counts.get(objective.kind) ?? 0).completed)
        && await bonus(client, userId, "mission", SESSION_BONUS.key, SESSION_BONUS.title, SESSION_BONUS.reward, day)) {
        awards.push({ kind: "mission", label: `${SESSION_BONUS.title}: all ${OBJECTIVES.length} objectives`, amount: SESSION_BONUS.reward });
      }
    }
    // The first research action of the day extends the research streak; milestones pay a bonus.
    if (isResearchKind(kind)) {
      const { streak, newDay } = await recordResearchDay(userId, day, client);
      const reward = STREAK_BONUSES[streak];
      if (newDay && reward && await bonus(client, userId, "streak", String(streak), `${streak}-day research streak`, reward, day)) {
        awards.push({ kind: "streak", label: `${streak}-day research streak`, amount: reward });
      }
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
  // Research XP and research badges.
  if (isResearchKind(kind)) { void evaluateUser(userId); }
  return awards;
}

/** Fire-and-forget activity recording; a reward failure never fails the research request itself. */
export function track(userId: number | undefined, kind: RewardKind, ref: string, details?: { league?: string | null; label?: string }): void {
  if (!userId) { return; }
  recordActivity(userId, kind, ref, details).catch((error: unknown) => console.error(`Could not record ${kind} reward`, error));
}

/**
 * Express middleware: records an activity after the route responds successfully.
 * `describe` returns the item (and league) the user looked at, or null to skip.
 */
export function rewardOn(kind: RewardKind, describe: (req: Request) => { ref: string; league?: string | null } | null = () => ({ ref: "" })) {
  return (req: Request, res: Response, next: NextFunction) => {
    res.on("finish", () => {
      if (res.statusCode !== 200) { return; }
      const item = describe(req);
      if (item) { track((req as ProfileRequest).user?.id, kind, item.ref, { league: item.league }); }
    });
    next();
  };
}

export async function rewardsSummary(userId: number) {
  const day = rewardDay();
  // A new profile starts at exactly $500 and $0 credits; the daily check-in begins the next day.
  const created = await pool.query<{ created_at: Date }>("SELECT created_at FROM users WHERE id=$1", [userId]);
  const firstDay = created.rows[0] ? rewardDay(created.rows[0].created_at) === day : false;
  if (!firstDay) { await recordActivity(userId, "daily_login", "login").catch((error: unknown) => console.error("Could not record daily check-in", error)); }
  const weekStart = rewardDay(new Date(Date.now() - 6 * 86_400_000));
  const [rows, history, totals, bankroll, researchDays, profile] = await Promise.all([
    pool.query<{ kind: string; ref: string; amount: string }>("SELECT kind, ref, amount FROM bankroll_rewards WHERE user_id=$1 AND reward_day=$2", [userId, day]),
    pool.query<{ id: string; kind: string; label: string; league: string | null; amount: string; created_at: Date }>(
      "SELECT id, kind, label, league, amount, created_at FROM bankroll_rewards WHERE user_id=$1 AND amount > 0 ORDER BY created_at DESC, id DESC LIMIT 30", [userId],
    ),
    pool.query<{ lifetime: string; count: string; actions: string }>(
      `SELECT COALESCE(SUM(amount),0) AS lifetime, COUNT(*) FILTER (WHERE amount > 0) AS count,
              COUNT(*) FILTER (WHERE kind NOT IN ('daily_login','mission','streak')) AS actions
       FROM bankroll_rewards WHERE user_id=$1`, [userId]),
    bankrollOverview(userId),
    pool.query<{ day: string }>(
      "SELECT DISTINCT reward_day::text AS day FROM bankroll_rewards WHERE user_id=$1 AND kind NOT IN ('daily_login','mission','streak') AND reward_day >= $2::date - 120 ORDER BY 1 DESC",
      [userId, day],
    ),
    pool.query<{ xp: number; best_streak: number }>("SELECT xp, best_streak FROM user_profiles WHERE user_id=$1", [userId]),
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
  const objectives = OBJECTIVES.map((objective) => {
    const distinct = new Set(today.filter((row) => row.kind === objective.kind).map((row) => row.ref)).size;
    const claimed = today.some((row) => row.kind === "mission" && row.ref === objective.key);
    const progress = objectiveProgress(objective, distinct);
    return { ...objective, ...progress, completed: claimed || progress.completed };
  });
  const days = researchDays.rows.map((row) => row.day);
  const week = Array.from({ length: 7 }, (_, index) => rewardDay(new Date(Date.now() - (6 - index) * 86_400_000)));
  const current = streakFrom(days, day);
  const xp = profile.rows[0]?.xp ?? 0;
  const level = levelFor(xp);
  const nextMilestone = Object.keys(STREAK_BONUSES).map(Number).find((milestone) => milestone > current) ?? null;
  return {
    day,
    timeZone: REWARD_TIME_ZONE,
    resetsAt: nextReset(),
    earnedToday: today.reduce((sum, row) => sum + Number(row.amount), 0),
    lifetimeEarned: Number(totals.rows[0].lifetime),
    lifetimeRewards: Number(totals.rows[0].count),
    researchActions: Number(totals.rows[0].actions),
    activities,
    objectives,
    session: {
      done: objectives.filter((objective) => objective.completed).length,
      total: objectives.length,
      complete: today.some((row) => row.kind === "mission" && row.ref === SESSION_BONUS.key),
      bonus: SESSION_BONUS.reward,
      actionsToday: today.filter((row) => isResearchKind(row.kind)).length,
    },
    streak: {
      current,
      best: Math.max(profile.rows[0]?.best_streak ?? 0, current),
      researchedToday: days.includes(day),
      week: week.map((date) => ({ date, researched: days.includes(date) })),
      nextMilestone,
      nextBonus: nextMilestone ? STREAK_BONUSES[nextMilestone] : null,
      weekStart,
    },
    progression: { xp, level: level.level, rank: level.rank, current: level.current, next: level.next, nextRank: nextRankFor(level.level) },
    history: history.rows.map((row) => ({ id: row.id, kind: row.kind, label: row.label, league: row.league, amount: Number(row.amount), createdAt: row.created_at.toISOString() })),
    bankroll,
  };
}
