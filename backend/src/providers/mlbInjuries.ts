import type { ProviderInjury } from "./espnInjuries";
import { fetchOfficialJson } from "./officialScores";

/**
 * MLB injured list from the MLB Stats API: each club's 40-man roster status (10/15/60-day IL) plus
 * the injury named in the "placed on the injured list" transaction. Backs up ESPN's MLB injury report.
 * Player ids are MLB's; callers map them to ESPN ids by name where they can.
 */

const MLB_API = (process.env.MLB_STATS_API_URL ?? "https://statsapi.mlb.com").replace(/\/+$/, "");
const TRANSACTION_DAYS = 120;

type Json = Record<string, unknown>;
const obj = (value: unknown): Json => (value && typeof value === "object" ? value as Json : {});
const arr = (value: unknown): Array<unknown> => (Array.isArray(value) ? value : []);
const str = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : typeof value === "number" ? String(value) : null);

/** Roster status codes for the injured list: D7, D10, D15, D60, and full-season (ILF). */
export const isInjuredListCode = (code: string | null) => Boolean(code && (/^D\d+$/.test(code) || code === "ILF"));

export interface IlTransaction { injury: string | null; side: string | null; note: string; date: string }

/**
 * "Placed RHP Adrian Houser on the 15-day injured list. Right forearm strain." → injury "Right forearm strain", side "Right".
 * Activations and other moves return null.
 */
export function parseIlTransaction(description: string, date: string): IlTransaction | null {
  if (!/injured list/i.test(description) || /activated|reinstated|returned/i.test(description)) { return null; }
  // The injury is the last sentence ("... retroactive to July 31, 2026. Left forearm strain."); none is given when the move is the last sentence.
  const last = description.trim().replace(/\.$/, "").split(/\.\s+/).at(-1)?.trim() ?? "";
  const after = last && !/injured list|retroactive/i.test(last) ? last : null;
  const side = after ? (/^(left|right)\b/i.exec(after)?.[1] ?? null) : null;
  return { injury: after, side: side ? side[0].toUpperCase() + side.slice(1).toLowerCase() : null, note: description, date };
}

const isoDay = (time: number) => new Date(time).toISOString().slice(0, 10);

export async function fetchMlbInjuries(now = Date.now()): Promise<Array<ProviderInjury>> {
  const teams = await fetchOfficialJson<{ teams?: Array<Json> }>(`${MLB_API}/api/v1/teams?sportId=1`);
  const clubs = arr(teams.teams).map(obj).filter((team) => str(team.id));
  const [rosters, transactions] = await Promise.all([
    Promise.all(clubs.map(async (club) => ({
      club,
      roster: await fetchOfficialJson<{ roster?: Array<Json> }>(`${MLB_API}/api/v1/teams/${str(club.id)}/roster?rosterType=40Man`).then((payload) => arr(payload.roster).map(obj)),
    }))),
    fetchOfficialJson<{ transactions?: Array<Json> }>(`${MLB_API}/api/v1/transactions?sportId=1&startDate=${isoDay(now - TRANSACTION_DAYS * 86_400_000)}&endDate=${isoDay(now)}`)
      .then((payload) => arr(payload.transactions).map(obj)).catch(() => [] as Array<Json>),
  ]);

  // Latest IL placement per player.
  const placements = new Map<string, IlTransaction>();
  for (const move of transactions) {
    const personId = str(obj(move.person).id);
    const date = str(move.effectiveDate) ?? str(move.date);
    const parsed = personId && date ? parseIlTransaction(str(move.description) ?? "", date) : null;
    const latest = personId ? placements.get(personId) : undefined;
    if (parsed && personId && (!latest || latest.date < parsed.date)) { placements.set(personId, parsed); }
  }

  return rosters.flatMap(({ club, roster }) => roster.filter((entry) => isInjuredListCode(str(obj(entry.status).code))).map((entry): ProviderInjury => {
    const person = obj(entry.person);
    const personId = str(person.id) ?? "";
    const status = obj(entry.status);
    const placement = placements.get(personId);
    const description = str(status.description) ?? "Injured list";
    const teamName = str(club.name) ?? "";
    return {
      id: `mlb-${personId}`, league: "mlb", athleteId: personId, name: str(person.fullName) ?? "",
      headshot: personId ? `https://img.mlbstatic.com/mlb-photos/image/upload/w_120,q_auto:best/v1/people/${personId}/headshot/67/current` : null,
      position: str(obj(entry.position).abbreviation) ?? "", positionName: str(obj(entry.position).name) ?? "",
      teamId: str(club.id) ?? "", teamAbbr: str(club.abbreviation) ?? "", teamName, teamNickname: str(club.teamName) ?? teamName,
      teamLogo: str(club.id) ? `https://www.mlbstatic.com/team-logos/${str(club.id)}.svg` : null,
      status: "Injured Reserve", providerStatus: description, injuryType: placement?.injury ?? null, location: null, detail: null, side: placement?.side ?? null,
      returnDate: null, shortComment: placement ? `${description}: ${placement.injury ?? "injury not specified"}` : description, longComment: placement?.note ?? "",
      reportedAt: placement ? new Date(`${placement.date}T12:00:00Z`).toISOString() : new Date(now).toISOString(), source: "MLB",
    };
  }));
}
