/**
 * Recent injury status changes, kept in memory so steam classification can tell a market reacting to
 * news apart from one reacting to money. Fed by injury.service whenever it records a status change.
 */

interface InjuryNewsItem { names: Array<string>; at: number }

const RETENTION_MS = 6 * 60 * 60_000;
const news = new Map<string, Array<InjuryNewsItem>>();

export function normalizeName(value: string): string {
  return value.toLowerCase().normalize("NFD").replaceAll(/\p{M}/gu, "").replaceAll(/[^a-z0-9 ]/g, "").replaceAll(/\s+/g, " ").trim();
}

export function noteInjuryNews(league: string, names: Array<string>, at = Date.now()): void {
  const list = (news.get(league) ?? []).filter((item) => at - item.at < RETENTION_MS);
  list.push({ names: names.flatMap((name) => name ? [normalizeName(name)] : []), at });
  news.set(league, list);
}

/** True when any of `names` (player or team) had an injury status change within `sinceMs`. */
export function hasInjuryNews(league: string, names: Array<string>, sinceMs: number, now = Date.now()): boolean {
  const wanted = new Set(names.flatMap((name) => name ? [normalizeName(name)] : []));
  if (!wanted.size) { return false; }
  return (news.get(league) ?? []).some((item) => now - item.at <= sinceMs && item.names.some((name) => wanted.has(name)));
}

export function resetInjuryNews(): void {
  news.clear();
}
