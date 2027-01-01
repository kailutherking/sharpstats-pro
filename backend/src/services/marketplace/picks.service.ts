import { z } from "zod";
import { pool } from "../../db/pool";
import { AppError } from "../../middleware/errors";
import { americanToDecimal } from "../evCalculator.service";
import { ODDS_SPORTS, SPORT_CONFIG } from "../oddsCatalog";
import { BET_TYPE_LABEL, betTypeOf, priceMarketLeg, SlipError } from "../simBetting.service";
import type { PricedLeg } from "../simBetting.service";
import { evaluateUser } from "../social/gamification.service";
import { notify } from "../social/notification.service";
import { authorName, followersOf, getPost, resultUnits } from "../social/pick.service";
import type { PostView } from "../social/pick.service";
import { ensureProfile } from "../social/profile.service";
import { DEFAULT_PREVIEW, PREVIEW_FIELDS } from "./access";
import { requirePremium } from "./launch";

const DAILY_LIMIT = 50;
const american = z.coerce.number().int().refine((value) => Math.abs(value) >= 100 && Math.abs(value) <= 100_000, "Enter American odds, such as -110 or +150");
const units = z.number().min(0.1).max(10).multipleOf(0.01);
const analysis = z.string().trim().max(500).default("");

export const publishSchema = z.discriminatedUnion("source", [
  /** A price from the odds board. The server looks the selection up again, so the saved terms are the board's, not the browser's. */
  z.object({
    source: z.literal("board"), access: z.enum(["free", "premium"]).default("free"), sport: z.enum(ODDS_SPORTS), gameId: z.string().trim().min(1).max(100),
    selectionId: z.string().trim().min(3).max(600), book: z.string().trim().regex(/^[a-z0-9_]{2,40}$/), american, units, analysis,
    previewFields: z.array(z.enum(PREVIEW_FIELDS)).max(PREVIEW_FIELDS.length).default(DEFAULT_PREVIEW), revealAfterSettlement: z.boolean().default(false),
  }),
  /** Typed in by hand: always free, always labelled unverified, never part of the verified record. */
  z.object({
    source: z.literal("manual"), sport: z.enum([...ODDS_SPORTS, "other"]), league: z.string().trim().max(80).default(""), event: z.string().trim().min(3).max(180),
    player: z.string().trim().max(120).default(""), market: z.string().trim().min(2).max(80), selection: z.string().trim().min(1).max(180), line: z.number().min(-1000).max(10_000).nullable().default(null),
    sportsbook: z.string().trim().min(2).max(80), american, units, analysis, eventStart: z.iso.datetime({ offset: true }),
  }),
]);
export type PublishInput = z.infer<typeof publishSchema>;

async function priced(input: Extract<PublishInput, { source: "board" }>): Promise<PricedLeg & { commenceTime: string }> {
  let leg: PricedLeg;
  try { leg = await priceMarketLeg({ kind: "market", ...input }, 0, () => ""); }
  catch (error) { throw error instanceof SlipError ? new AppError(error.message, error.status) : error; }
  const { commenceTime } = leg;
  if (leg.live || !commenceTime || Date.parse(commenceTime) <= Date.now()) { throw new AppError("That game has started. Picks are published before the start.", 409); }
  if (leg.changed) { throw new AppError(`The price moved to ${leg.american > 0 ? "+" : ""}${leg.american}. Review it and publish again.`, 409); }
  return { ...leg, commenceTime };
}

async function requireCreator(userId: number): Promise<void> {
  const creator = await pool.query<{ status: string }>("SELECT status FROM creators WHERE user_id=$1", [userId]);
  if (creator.rows[0]?.status !== "approved") { throw new AppError("Premium picks are for approved creators. Apply in Creator Studio.", 403); }
}

export async function publishPick(userId: number, input: PublishInput): Promise<PostView> {
  await ensureProfile(userId);
  const premium = input.source === "board" && input.access === "premium";
  if (premium) { requirePremium(); await requireCreator(userId); }
  const leg = input.source === "board" ? await priced(input) : null;
  if (input.source === "manual" && Date.parse(input.eventStart) <= Date.now()) { throw new AppError("That event has started. Picks are published before the start.", 409); }
  const client = await pool.connect();
  let postId: number;
  try {
    await client.query("BEGIN");
    // One publish at a time per author, so the duplicate and daily checks can't be raced.
    const profile = await client.query<{ is_public: boolean }>("SELECT is_public FROM user_profiles WHERE user_id=$1 FOR UPDATE", [userId]);
    if (!profile.rows[0]?.is_public) { throw new AppError("Turn on your public profile in Settings before publishing picks.", 409); }
    const today = await client.query<{ count: string }>("SELECT COUNT(*) FROM posts WHERE user_id=$1 AND kind='pick' AND created_at > NOW() - INTERVAL '1 day'", [userId]);
    if (Number(today.rows[0]?.count) >= DAILY_LIMIT) { throw new AppError(`You can publish up to ${DAILY_LIMIT} picks a day.`, 429); }
    const type = leg ? BET_TYPE_LABEL[betTypeOf(leg.marketType)] : "";
    if (leg) {
      const duplicate = await client.query(
        `SELECT 1 FROM posts p JOIN pick_details d ON d.post_id=p.id WHERE p.user_id=$1 AND p.event_id=$2 AND p.market_key=$3 AND d.participant=$4 AND d.selection=$5 AND p.result='pending' AND p.visibility <> 'private'`,
        [userId, leg.gameId, leg.marketKey, leg.participant, leg.selection]);
      if (duplicate.rowCount) { throw new AppError("You already have an open pick on this selection.", 409); }
    }
    const subject = leg?.participant ? `${leg.participant} ${leg.selection}` : leg?.selection;
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO posts(user_id, kind, body, visibility, sport, league, event, event_id, market_key, bet_type, selection, line_value, odds, units, sportsbook, event_start, locked, access, self_reported, preview_fields, reveal_after_settlement)
       VALUES($1,'pick',$2,'public',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING id`,
      input.source === "board" && leg
        ? [userId, input.analysis, SPORT_CONFIG[leg.sport].label, leg.sport === "ncaab" ? "NCAA Men's Basketball" : SPORT_CONFIG[leg.sport].label, leg.event.slice(0, 180), leg.gameId, leg.marketKey, type,
          subject?.slice(0, 180), leg.point, leg.decimal, input.units, leg.bookName, leg.commenceTime, true, input.access, false, input.access === "premium" ? [...new Set(input.previewFields)] : [], input.revealAfterSettlement]
        : input.source === "manual"
          ? [userId, input.analysis, input.sport === "other" ? "Other" : SPORT_CONFIG[input.sport].label, input.league || (input.sport === "other" ? "" : SPORT_CONFIG[input.sport].label), input.event, null, null, input.market,
            input.player ? `${input.player} ${input.selection}`.slice(0, 180) : input.selection, input.line, americanToDecimal(input.american), input.units, input.sportsbook, input.eventStart, false, "free", true, [], false]
          : []);
    postId = Number(inserted.rows[0]?.id);
    if (leg) {
      await client.query(
        `INSERT INTO pick_details(post_id, sport, game_id, home_team, away_team, market_type, period, selection, participant, point, book_key, line_id, odds_american, price_seen_at, espn_event_id)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [postId, leg.sport, leg.gameId, leg.homeTeam, leg.awayTeam, leg.marketType, leg.period, leg.selection, leg.participant, leg.point, leg.book, leg.lineId, leg.american, leg.seenAt ?? null,
          leg.gameId.startsWith("espn-") ? leg.gameId.slice(5) : null]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
  void announce(userId, postId, premium).catch((error: unknown) => console.warn("Pick notifications failed", error instanceof Error ? error.message : error));
  void evaluateUser(userId);
  return getPost(userId, postId);
}

/** Premium notifications name the creator and league only, so nothing leaks if one is forwarded or emailed. */
async function announce(userId: number, postId: number, premium: boolean): Promise<void> {
  const [author, post] = await Promise.all([authorName(userId), getPost(userId, postId)]);
  const link = { page: "Community", postId };
  if (premium) {
    const subscribers = await pool.query<{ id: number }>(
      `SELECT subscriber_id AS id FROM creator_subscriptions WHERE creator_id=$1 AND access_until > NOW()
       UNION SELECT user_id FROM creator_access_grants WHERE creator_id=$1 AND expires_at > NOW()`, [userId]);
    await notify(subscribers.rows.map((row) => ({ userId: row.id, type: "premium_pick" as const, title: `${author.name} published a premium pick`, body: `${post.pick?.league ?? "New"} pick. Open it in SharpStats.`, link, dedupeKey: `pick:${postId}` })));
    return;
  }
  const followers = await followersOf(userId);
  await notify(followers.map((follower) => ({ userId: follower, type: "following_pick" as const, title: `${author.name} published a free pick`, body: `${post.pick?.selection ?? ""} · ${post.pick?.event ?? ""}`, link, dedupeKey: `pick:${postId}` })));
}

export async function savePick(userId: number, postId: number, saved: boolean): Promise<PostView> {
  const post = await getPost(userId, postId);
  if (post.kind !== "pick") { throw new AppError("Only picks can be saved."); }
  await pool.query(saved ? "INSERT INTO saved_posts(user_id, post_id) VALUES($1,$2) ON CONFLICT DO NOTHING" : "DELETE FROM saved_posts WHERE user_id=$1 AND post_id=$2", [userId, postId]);
  return { ...post, saved };
}

/** Only the written analysis can change, and the old text stays readable next to the reason. */
export async function reviseAnalysis(userId: number, postId: number, input: { analysis: string; reason: string }): Promise<PostView> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const post = await client.query<{ body: string }>("SELECT body FROM posts WHERE id=$1 AND user_id=$2 AND kind='pick' AND removed_at IS NULL FOR UPDATE", [postId, userId]);
    const previous = post.rows[0];
    if (!previous) { throw new AppError("Pick not found", 404); }
    if (previous.body === input.analysis) { throw new AppError("Nothing changed."); }
    await client.query("INSERT INTO pick_revisions(post_id, editor_id, editor_role, field, previous_value, new_value, reason) VALUES($1,$2,'author','analysis',$3,$4,$5)", [postId, userId, previous.body, input.analysis, input.reason]);
    await client.query("UPDATE posts SET body=$2 WHERE id=$1", [postId, input.analysis]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
  return getPost(userId, postId);
}

export async function listRevisions(viewerId: number, postId: number) {
  const post = await getPost(viewerId, postId);
  const rows = await pool.query<{ editor_role: "author" | "admin"; field: "analysis" | "result"; previous_value: string; new_value: string; reason: string; created_at: Date }>(
    "SELECT editor_role, field, previous_value, new_value, reason, created_at FROM pick_revisions WHERE post_id=$1 ORDER BY created_at, id", [postId]);
  return rows.rows.map((row) => {
    // Everyone can see that an edit happened. Its text is part of the paid content.
    const hidden = !post.unlocked && row.field === "analysis";
    return { by: row.editor_role, field: row.field, previous: hidden ? null : row.previous_value, next: hidden ? null : row.new_value, reason: hidden ? null : row.reason, at: row.created_at.toISOString() };
  });
}

/** The author's word for a hand-entered pick. It stays labelled self-reported and out of every ranking. */
export async function selfGrade(userId: number, postId: number, result: "win" | "loss" | "push" | "void"): Promise<PostView> {
  const post = await getPost(userId, postId);
  if (!post.isMine || !post.selfReported || !post.pick) { throw new AppError("Only your own self-reported picks can be graded by hand.", 403); }
  if (post.pick.result !== "pending") { throw new AppError("This pick is already settled.", 409); }
  if (post.pick.eventStart && Date.parse(post.pick.eventStart) > Date.now()) { throw new AppError("Wait until the event has started.", 409); }
  await pool.query("UPDATE posts SET result=$2, result_units=$3, settled_at=NOW(), settlement_source='Self-reported by the author' WHERE id=$1 AND result='pending'",
    [postId, result, resultUnits(result, post.pick.odds ?? 1, post.pick.units ?? 1)]);
  return getPost(userId, postId);
}
