import { easternDateOf, fetchLiveScoreboard, fetchScoreboardForDate, isInProgress, periodLabel } from "./espnLive";
import type { LiveSituation, LiveStatus, LiveTeam, ProviderLiveGame, SituationPlayer } from "./espnLive";
import { StatsProviderError } from "./espnStats";
import type { League } from "./espnStats";

/**
 * Scoreboards from the leagues' own public feeds (MLB Stats API, NHL web API). They back up ESPN for
 * MLB and NHL: live games, Games of the Day results and wager grading keep working when ESPN refuses
 * the server. Game ids are the leagues' own (MLB gamePk, NHL game id), not ESPN event ids.
 */

const MLB_API = (process.env.MLB_STATS_API_URL ?? "https://statsapi.mlb.com").replace(/\/+$/, "");
const NHL_API = (process.env.NHL_API_URL ?? "https://api-web.nhle.com").replace(/\/+$/, "");
const TIMEOUT_MS = Number(process.env.LIVE_PROVIDER_TIMEOUT_MS ?? 12_000);

export const OFFICIAL_SOURCES: Partial<Record<League, string>> = {
  mlb: "MLB Stats API (official scores) · The Odds API (sportsbook prices)",
  nhl: "NHL official API (scores) · The Odds API (sportsbook prices)",
};

type Json = Record<string, unknown>;
const obj = (value: unknown): Json => (value && typeof value === "object" ? value as Json : {});
const arr = (value: unknown): Array<unknown> => (Array.isArray(value) ? value : []);
const str = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : typeof value === "number" ? String(value) : null);
const num = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
/** NHL fields come as `{ default: "Bruins", fr: "..." }`. */
const text = (value: unknown): string | null => str(obj(value).default) ?? str(value);

export async function fetchOfficialJson<T>(url: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "SharpStatsPro/1.8 (+live research)" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    throw new StatsProviderError(`Official league feed unreachable: ${error instanceof Error ? error.message : "network error"}`);
  }
  if (!response.ok) { throw new StatsProviderError(`Official league feed request failed (${response.status})`, response.status); }
  return response.json() as Promise<T>;
}

/** YYYYMMDD → YYYY-MM-DD. */
const isoDate = (date: string) => `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`;

const EMPTY_SITUATION: LiveSituation = {
  possessionTeamId: null, lastPlay: null, down: null, distance: null, yardLine: null, downDistance: null, possessionText: null, isRedZone: false,
  balls: null, strikes: null, outs: null, onFirst: false, onSecond: false, onThird: false, pitcher: null, batter: null, powerPlay: null, penalties: [],
};

function team(fields: Partial<LiveTeam> & Pick<LiveTeam, "id" | "name" | "shortName" | "abbr">): LiveTeam {
  return { logo: null, score: null, record: null, linescores: [], winner: false, timeouts: null, fouls: null, inBonus: null, shots: null, ...fields };
}

function startLabel(startTime: string): string {
  return new Date(startTime).toLocaleString("en-US", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York", timeZoneName: "short" });
}

/* ---------- MLB ---------- */

function mlbStatus(status: Json): LiveStatus {
  const abstract = str(status.abstractGameState) ?? "";
  const detailed = str(status.detailedState) ?? "";
  if (/postponed|cancelled|canceled|suspended|forfeit/i.test(detailed)) { return "postponed"; }
  if (/delay/i.test(detailed) && abstract !== "Final") { return "delayed"; }
  if (abstract === "Final") { return "final"; }
  if (abstract === "Live") { return "live"; }
  return "pregame";
}

function mlbPlayer(value: unknown): SituationPlayer | null {
  const node = obj(value);
  const id = str(node.id);
  return id ? { id, name: str(node.fullName) ?? "", summary: null, headshot: null } : null;
}

export function normalizeMlbGame(game: Json): ProviderLiveGame | null {
  const id = str(game.gamePk);
  const teams = obj(game.teams);
  if (!id) { return null; }
  const status = mlbStatus(obj(game.status));
  const line = obj(game.linescore);
  const innings = arr(line.innings).map(obj);
  const side = (key: "home" | "away") => {
    const node = obj(teams[key]);
    const info = obj(node.team);
    const record = obj(node.leagueRecord);
    const name = str(info.name) ?? "";
    return team({
      id: str(info.id) ?? "", name, shortName: str(info.teamName) ?? name, abbr: str(info.abbreviation) ?? "",
      logo: str(info.id) ? `https://www.mlbstatic.com/team-logos/${str(info.id)}.svg` : null,
      score: status === "pregame" ? null : num(node.score) ?? num(obj(obj(line.teams)[key]).runs),
      record: num(record.wins) !== null && num(record.losses) !== null ? `${num(record.wins)}-${num(record.losses)}` : null,
      linescores: innings.map((inning) => num(obj(inning[key]).runs)),
      winner: node.isWinner === true,
    });
  };
  const home = side("home");
  const away = side("away");
  const period = num(line.currentInning) ?? 0;
  const half = str(line.inningState) ?? str(line.inningHalf) ?? "";
  const startTime = str(game.gameDate) ?? new Date().toISOString();
  const detailed = str(obj(game.status).detailedState) ?? "";
  const statusDetail = status === "pregame" ? startLabel(startTime)
    : status === "final" ? (period > 9 ? `Final/${period}` : "Final")
      : status === "live" ? `${half} ${str(line.currentInningOrdinal) ?? ""}`.trim() : detailed;
  const offense = obj(line.offense);
  const live = isInProgress(status);
  const situation: LiveSituation = live ? {
    ...EMPTY_SITUATION,
    balls: num(line.balls), strikes: num(line.strikes), outs: num(line.outs),
    onFirst: Boolean(offense.first), onSecond: Boolean(offense.second), onThird: Boolean(offense.third),
    batter: mlbPlayer(offense.batter), pitcher: mlbPlayer(obj(line.defense).pitcher),
    possessionTeamId: str(obj(offense.team).id),
  } : { ...EMPTY_SITUATION };
  return {
    id, league: "mlb", name: `${away.name} at ${home.name}`, shortName: `${away.abbr} @ ${home.abbr}`, startTime, status, statusDetail,
    clock: null, period, periodLabel: status === "pregame" ? null : periodLabel("mlb", period, statusDetail),
    home, away, situation, venue: str(obj(game.venue).name), broadcast: null, homeWinProbability: null, espnOdds: { current: null, open: null },
  };
}

export async function fetchMlbScoreboard(date: string): Promise<Array<ProviderLiveGame>> {
  const payload = await fetchOfficialJson<{ dates?: Array<Json> }>(`${MLB_API}/api/v1/schedule?sportId=1&date=${isoDate(date)}&hydrate=linescore,team`);
  return arr(payload.dates).map(obj).flatMap((day) => arr(day.games).map(obj)).map(normalizeMlbGame).filter((game): game is ProviderLiveGame => game !== null);
}

/* ---------- NHL ---------- */

function nhlStatus(game: Json): LiveStatus {
  const state = str(game.gameState) ?? "";
  const schedule = str(game.gameScheduleState) ?? "OK";
  if (schedule === "PPD" || schedule === "CNCL" || schedule === "SUSP") { return "postponed"; }
  if (state === "FINAL" || state === "OFF") { return "final"; }
  if (state === "LIVE" || state === "CRIT") { return obj(game.clock).inIntermission === true ? "end_period" : "live"; }
  return "pregame";
}

export function normalizeNhlGame(game: Json, places: Map<string, string>): ProviderLiveGame | null {
  const id = str(game.id);
  if (!id) { return null; }
  const status = nhlStatus(game);
  const side = (key: "homeTeam" | "awayTeam") => {
    const node = obj(game[key]);
    const teamId = str(node.id) ?? "";
    const nickname = text(node.commonName) ?? text(node.name) ?? "";
    const place = text(node.placeName) ?? places.get(teamId) ?? "";
    return team({
      id: teamId, name: place ? `${place} ${nickname}` : nickname, shortName: nickname, abbr: str(node.abbrev) ?? "", logo: str(node.logo),
      score: status === "pregame" ? null : num(node.score), shots: num(node.sog),
    });
  };
  const home = side("homeTeam");
  const away = side("awayTeam");
  if (status === "final") {
    if ((home.score ?? 0) > (away.score ?? 0)) { home.winner = true; } else if ((away.score ?? 0) > (home.score ?? 0)) { away.winner = true; }
  }
  const descriptor = obj(game.periodDescriptor);
  const period = num(descriptor.number) ?? num(game.period) ?? 0;
  const periodType = str(descriptor.periodType) ?? "REG";
  const clock = obj(game.clock);
  const startTime = str(game.startTimeUTC) ?? new Date().toISOString();
  const shootout = periodType === "SO";
  const label = status === "pregame" ? null : periodLabel("nhl", period, shootout ? "Shootout" : "");
  const finalSuffix = periodType === "OT" ? "/OT" : shootout ? "/SO" : "";
  const statusDetail = status === "pregame" ? startLabel(startTime)
    : status === "final" ? `Final${finalSuffix}`
      : status === "postponed" ? "Postponed"
        : status === "end_period" ? `End of ${label ?? `P${period}`}` : `${str(clock.timeRemaining) ?? ""} - ${label ?? ""}`.trim();
  const situationNode = obj(game.situation);
  const powerPlay = (["homeTeam", "awayTeam"] as const).find((key) => arr(obj(situationNode[key]).situationDescriptions).includes("PP"));
  return {
    id, league: "nhl", name: `${away.name} at ${home.name}`, shortName: `${away.abbr} @ ${home.abbr}`, startTime, status, statusDetail,
    clock: isInProgress(status) ? str(clock.timeRemaining) : null, period, periodLabel: label, home, away,
    situation: {
      ...EMPTY_SITUATION,
      powerPlay: powerPlay && isInProgress(status) ? { teamId: (powerPlay === "homeTeam" ? home : away).id, strength: "PP", timeRemaining: str(situationNode.timeRemaining) } : null,
    },
    venue: text(game.venue), broadcast: arr(game.tvBroadcasts).map(obj).map((item) => str(item.network)).find(Boolean) ?? null,
    homeWinProbability: null, espnOdds: { current: null, open: null },
  };
}

export async function fetchNhlScoreboard(date: string): Promise<Array<ProviderLiveGame>> {
  const day = isoDate(date);
  // The score feed has clocks and situations but only nicknames; the schedule adds city names.
  const [score, schedule] = await Promise.all([
    fetchOfficialJson<{ games?: Array<Json> }>(`${NHL_API}/v1/score/${day}`),
    fetchOfficialJson<{ gameWeek?: Array<Json> }>(`${NHL_API}/v1/schedule/${day}`).catch(() => ({ gameWeek: [] as Array<Json> })),
  ]);
  const places = new Map<string, string>();
  for (const game of arr(schedule.gameWeek).map(obj).flatMap((week) => arr(week.games).map(obj))) {
    for (const key of ["homeTeam", "awayTeam"]) {
      const node = obj(game[key]);
      const place = text(node.placeName);
      const teamId = str(node.id);
      if (teamId && place) { places.set(teamId, place); }
    }
  }
  return arr(score.games).map(obj).map((game) => normalizeNhlGame(game, places)).filter((game): game is ProviderLiveGame => game !== null);
}

/* ---------- ESPN first, official feed second ---------- */

export const hasOfficialScoreboard = (league: League) => league === "mlb" || league === "nhl";

/** One date's games from the league's own feed, or null for leagues without one. */
export async function fetchOfficialScoreboard(league: League, date: string): Promise<Array<ProviderLiveGame> | null> {
  if (league === "mlb") { return fetchMlbScoreboard(date); }
  if (league === "nhl") { return fetchNhlScoreboard(date); }
  return null;
}

/** Today's games plus yesterday's still in progress, like ESPN's live scoreboard. */
export async function fetchOfficialLiveScoreboard(league: League, now = Date.now()): Promise<Array<ProviderLiveGame> | null> {
  if (!hasOfficialScoreboard(league)) { return null; }
  const [today, yesterday] = await Promise.all([
    fetchOfficialScoreboard(league, easternDateOf(now)),
    fetchOfficialScoreboard(league, easternDateOf(now - 86_400_000)).catch(() => []),
  ]);
  const games = new Map<string, ProviderLiveGame>();
  for (const game of yesterday ?? []) { if (isInProgress(game.status)) { games.set(game.id, game); } }
  for (const game of today ?? []) { games.set(game.id, game); }
  return [...games.values()];
}

export interface Scoreboard { games: Array<ProviderLiveGame>; source: "espn" | "official" }

/** Live scoreboard from ESPN, or from the league's own feed (MLB, NHL) when ESPN fails. */
export async function liveScoreboard(league: League): Promise<Scoreboard> {
  try {
    return { games: await fetchLiveScoreboard(league), source: "espn" };
  } catch (error) {
    const official = await fetchOfficialLiveScoreboard(league).catch(() => null);
    if (!official) { throw error; }
    return { games: official, source: "official" };
  }
}

/** One date's games from ESPN, or from the league's own feed (MLB, NHL) when ESPN fails. Used for grading. */
export async function scoreboardForDate(league: League, date: string): Promise<Array<ProviderLiveGame>> {
  try {
    return await fetchScoreboardForDate(league, date);
  } catch (error) {
    const official = await fetchOfficialScoreboard(league, date).catch(() => null);
    if (!official) { throw error; }
    return official;
  }
}
