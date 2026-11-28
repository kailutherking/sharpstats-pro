import { create } from "zustand";
import type { League } from "./statsTypes";
import type { OddsSport } from "./oddsTypes";

/** Cross-page deep links (notifications, feed items) without a router. */
interface NavState {
  page: string | null;
  community: { handle?: string; postId?: number; tab?: "feed" | "picks" | "leaderboards" | "profile" } | null;
  live: { league: League; gameId: string } | null;
  /** Odds screen tab (e.g. "props") and league to open. */
  odds: { tab?: string; sport?: OddsSport } | null;
  go: (page: string, target?: { community?: NavState["community"]; live?: NavState["live"]; odds?: NavState["odds"] }) => void;
  consumePage: () => void;
  consumeCommunity: () => void;
  consumeLive: () => void;
  consumeOdds: () => void;
}

export const useNavStore = create<NavState>((set) => ({
  page: null,
  community: null,
  live: null,
  odds: null,
  go: (page, target) => set({ page, community: target?.community ?? null, live: target?.live ?? null, odds: target?.odds ?? null }),
  consumePage: () => set({ page: null }),
  consumeCommunity: () => set({ community: null }),
  consumeLive: () => set({ live: null }),
  consumeOdds: () => set({ odds: null }),
}));
