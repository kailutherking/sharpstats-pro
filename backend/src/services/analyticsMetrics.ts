export type SettledResult = "win" | "loss" | "push";

/** Longest run of consecutive wins (pushes neither extend nor break a streak). */
export function longestWinStreak(results: Array<SettledResult>): number {
  let best = 0;
  let run = 0;
  for (const result of results) {
    if (result === "win") { best = Math.max(best, ++run); }
    else if (result === "loss") { run = 0; }
  }
  return best;
}

/** Current streak from the most recent decision backwards, e.g. { type: "win", length: 3 }. */
export function currentStreak(results: Array<SettledResult>): { type: "win" | "loss"; length: number } | null {
  const decisions = results.filter((result) => result !== "push");
  const last = decisions.at(-1);
  if (!last) { return null; }
  let length = 0;
  for (let index = decisions.length - 1; index >= 0 && decisions[index] === last; index--) { length++; }
  return { type: last, length };
}

export interface GroupRow { name: string; decisions: string | number; wins: string | number; profit_loss: string | number }

/** The group with the highest settled profit, or null when nothing has been settled. */
export function bestGroup(rows: Array<GroupRow>): { name: string; profit_loss: number; decisions: number; win_rate: number } | null {
  const ranked = rows
    .filter((row) => row.name && Number(row.decisions) + Math.abs(Number(row.profit_loss)) > 0)
    .sort((a, b) => Number(b.profit_loss) - Number(a.profit_loss));
  const top = ranked[0];
  if (!top) { return null; }
  const decisions = Number(top.decisions);
  return { name: top.name, profit_loss: Number(top.profit_loss), decisions, win_rate: decisions ? Number(top.wins) / decisions * 100 : 0 };
}
