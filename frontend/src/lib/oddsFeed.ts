import type { ProviderStatus } from "./oddsTypes";

export type FeedStateKind = "ok" | "unavailable" | "connecting" | "no-games" | "unpriced";

export interface FeedState {
  kind: FeedStateKind;
  title: string;
  detail: string;
}

/**
 * Why a league's market list is empty, so an outage isn't reported as "no games".
 * `games` counts upcoming/live games; `gamesWithLines` those with at least one priced side.
 */
export function feedState(status: ProviderStatus | undefined, league: string, games: number, gamesWithLines: number): FeedState {
  if (gamesWithLines > 0) {return { kind: "ok", title: "", detail: "" };}
  if (status?.lastError?.includes("(403)")) {
    return {
      kind: "unavailable",
      title: "Live odds data is currently unavailable.",
      detail: "The odds provider is refusing requests from our servers. Lines will return once the full sportsbook feed is connected.",
    };
  }
  if (status?.lastError) {
    return {
      kind: "unavailable",
      title: "Live odds data is currently unavailable.",
      detail: `The odds feed returned an error (${status.lastError}). Lines will appear automatically when it recovers.`,
    };
  }
  if (!status?.lastSuccessAt) {
    return status?.lastAttemptAt
      ? { kind: "connecting", title: "Connecting to the odds feed…", detail: "The first refresh is still running. Lines usually appear within a minute." }
      : { kind: "unavailable", title: "Odds provider unavailable.", detail: "No sportsbook feed has responded yet. Configure an active sportsbook feed, then refresh." };
  }
  if (games > 0) {
    return { kind: "unpriced", title: `No ${league} prices posted yet`, detail: `${games} upcoming ${games === 1 ? "game is" : "games are"} on the schedule, but sportsbooks haven't posted lines yet. Check back closer to tip-off.` };
  }
  return { kind: "no-games", title: `No ${league} lines right now`, detail: "No upcoming games in this league over the next few days. Try another league." };
}

/** One plain-language line for bettors when the feed is limited; technical detail stays in diagnostics. */
export function limitedFeedNotice(status: ProviderStatus | undefined): string | null {
  if (!status?.warning) {return null;}
  return status.mode === "espn" || status.warning.includes("ESPN")
    ? "Showing DraftKings lines only right now. More sportsbooks appear once the full odds feed is connected."
    : "The odds feed is running in a limited mode. Some sportsbooks or markets may be missing.";
}
