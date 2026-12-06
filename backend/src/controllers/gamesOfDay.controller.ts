import type { NextFunction, Response } from "express";
import type { League } from "../providers/espnStats";
import { GOTD_LEAGUES, gamesOfDay, gamesOfDayFor } from "../services/gamesOfDay.service";
import type { ProfileRequest } from "../types";

/** `/ncaa` is the public path for NCAA men's basketball (`ncaab` internally). */
const ALIASES: Record<string, League> = { ncaa: "ncaab", ncaab: "ncaab" };

export function leagueParam(value: string): League | null {
  const key = value.toLowerCase();
  const league = ALIASES[key] ?? key;
  return (GOTD_LEAGUES as string[]).includes(league) ? league as League : null;
}

export async function allGamesOfDay(req: ProfileRequest, res: Response, next: NextFunction) {
  try {
    res.json(await gamesOfDay({ refresh: req.query.refresh === "true", preview: req.query.preview === "true" }));
  } catch (error) {
    next(error);
  }
}

export async function leagueGamesOfDay(req: ProfileRequest, res: Response, next: NextFunction) {
  const league = leagueParam(String(req.params.league));
  if (!league) {
    res.status(404).json({ error: "Unknown league. Use nba, nfl, mlb, nhl or ncaa." });
    return;
  }
  try {
    res.json(await gamesOfDayFor(league, { refresh: req.query.refresh === "true", preview: req.query.preview === "true" }));
  } catch (error) {
    next(error);
  }
}
