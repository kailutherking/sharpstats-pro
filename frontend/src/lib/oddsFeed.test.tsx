import { feedState, limitedFeedNotice } from "./oddsFeed";
import type { ProviderStatus } from "./oddsTypes";

const base: ProviderStatus = {
  mode: "espn", label: "ESPN odds feed (DraftKings)", configured: false, connected: true, lastSuccessAt: "2026-12-06T12:00:00Z",
  lastAttemptAt: "2026-12-06T12:00:00Z", lastError: null, nextRefreshAt: null, refreshSeconds: 30, throttled: false, credits: null,
  unsupportedMarkets: [], streamClients: 0, notes: [], provider: "theoddsapi", warning: null, pacing: null,
};

describe("feedState", () => {
  it("is ok whenever some game has lines", () => {
    expect(feedState({ ...base, lastError: "boom" }, "NBA", 5, 1).kind).toBe("ok");
  });

  it("reports a provider error instead of 'no lines'", () => {
    const state = feedState({ ...base, lastError: "ESPN scoreboard request failed (503)" }, "NBA", 0, 0);
    expect(state.kind).toBe("unavailable");
    expect(state.title).toBe("Live odds data is currently unavailable.");
    expect(state.detail).toContain("503");
  });

  it("does not promise recovery when the provider blocks the server (403)", () => {
    const state = feedState({ ...base, lastSuccessAt: null, lastError: "ESPN scoreboard request failed (403)" }, "NBA", 0, 0);
    expect(state.kind).toBe("unavailable");
    expect(state.detail).toMatch(/refusing requests/);
    expect(state.detail).not.toMatch(/recovers/);
  });

  it("separates never-connected, first load, unpriced and empty leagues", () => {
    expect(feedState(undefined, "NBA", 0, 0).title).toBe("Odds provider unavailable.");
    expect(feedState({ ...base, lastSuccessAt: null }, "NBA", 0, 0).kind).toBe("connecting");
    expect(feedState(base, "NBA", 3, 0).kind).toBe("unpriced");
    expect(feedState(base, "NBA", 0, 0).title).toBe("No NBA lines right now");
  });
});

describe("limitedFeedNotice", () => {
  it("hides env-var details from bettors", () => {
    expect(limitedFeedNotice(base)).toBeNull();
    const notice = limitedFeedNotice({ ...base, warning: "ODDS_PROVIDER is theoddsapi but ODDS_API_KEY is empty. Showing DraftKings lines from ESPN until a key is set." });
    expect(notice).toMatch(/DraftKings lines only/);
    expect(notice).not.toContain("ODDS_API_KEY");
  });
});
