import type { PoolClient } from "pg";
import { z } from "zod";
import { pool } from "../db/pool";
import type { BetRow } from "../types";

export interface CreateBetInput {
  sport: string;
  league: string;
  event: string;
  bet_type: string;
  team_player: string;
  odds: number;
  stake: number;
  result: BetRow["result"];
  sportsbook: string;
  bet_date: string;
  closing_odds: number | null;
  market_key: string;
  selection: string;
  line_value: number | null;
  event_id: string | null;
  notes: string;
}

export const betSchema = z.object({
  sport: z.string().trim().min(1).max(60),
  league: z.string().trim().max(80).default(""),
  event: z.string().trim().min(1).max(180),
  bet_type: z.string().trim().min(1).max(80).default("Moneyline"),
  team_player: z.string().trim().max(120).default(""),
  odds: z.coerce.number().finite().gt(1).max(1000),
  stake: z.coerce.number().finite().gt(0).max(1_000_000),
  result: z.enum(["pending", "win", "loss", "push"]).default("pending"),
  sportsbook: z.string().trim().min(1).max(80),
  bet_date: z.coerce.date().default(() => new Date()),
  closing_odds: z.preprocess(
    (value) => value === "" || value === undefined ? null : value,
    z.union([z.coerce.number().gt(1).max(1000), z.null()]),
  ),
  market_key: z.string().trim().min(1).max(80).default("h2h"),
  selection: z.string().trim().max(180).default(""),
  line_value: z.preprocess(
    (value) => value === "" || value === undefined ? null : value,
    z.union([z.coerce.number().finite().min(-10000).max(10000), z.null()]),
  ).default(null),
  event_id: z.preprocess(
    (value) => value === "" || value === undefined ? null : value,
    z.union([z.string().trim().max(100), z.null()]),
  ),
  notes: z.string().max(2000).default(""),
});

/**
 * Parses a partial bet update, keeping only the fields the client sent.
 * Zod 4 applies `.default()` values inside `.partial()`, so parsing alone would
 * reset unsent fields (bet date, notes, selection, line...) on every update.
 */
export function parseBetPatch(body: unknown): Partial<z.infer<typeof betSchema>> {
  const parsed = betSchema.partial().parse(body);
  const sent = body && typeof body === "object" ? new Set(Object.keys(body)) : new Set<string>();
  return Object.fromEntries(Object.entries(parsed).filter(([key]) => sent.has(key))) as Partial<z.infer<typeof betSchema>>;
}

export function calculateProfitLoss(result: BetRow["result"], odds: number, stake: number): number {
  if (result === "win") return Number((stake * (odds - 1)).toFixed(2));
  if (result === "loss") return -stake;
  return 0;
}

export async function syncBankroll(client: PoolClient, userId: number): Promise<void> {
  await client.query(
    `UPDATE bankroll b SET current_bankroll = GREATEST(0, b.starting_bankroll +
      COALESCE((SELECT SUM(profit_loss) FROM bets WHERE user_id = $1), 0)),
      updated_at = NOW() WHERE b.user_id = $1`,
    [userId],
  );
}

export async function createBet(userId: number, data: CreateBetInput) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const profitLoss = calculateProfitLoss(data.result, Number(data.odds), Number(data.stake));
    const result = await client.query(
      `INSERT INTO bets (user_id, sport, league, event, bet_type, team_player, odds, stake, result,
       profit_loss, sportsbook, bet_date, closing_odds, market_key, selection, line_value, event_id, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING *`,
      [userId, data.sport, data.league, data.event, data.bet_type, data.team_player,
        data.odds, data.stake, data.result, profitLoss, data.sportsbook, data.bet_date,
        data.closing_odds, data.market_key, data.selection, data.line_value, data.event_id, data.notes],
    );
    await syncBankroll(client, userId);
    await client.query("COMMIT");
    return result.rows[0] as BetRow;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
