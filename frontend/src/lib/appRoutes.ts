import {
  BarChart3, BrainCircuit, Compass, FileSpreadsheet, Flame, FlaskConical, HeartPulse,
  BadgeDollarSign, CircleUser, Crown, LayoutDashboard, Radio, Rss, Settings2, ShieldCheck, Target, Ticket, Trophy, UserSearch, Users, Wallet, Zap,
} from "lucide-react";

export const routes = {
  Overview: { path: "/overview", icon: LayoutDashboard, section: "WORKSPACE" },
  "Make A Bet": { path: "/bets", icon: FileSpreadsheet, section: "WORKSPACE" },
  Analytics: { path: "/analytics", icon: BarChart3, section: "WORKSPACE" },
  Community: { path: "/community", icon: Users, section: "WORKSPACE" },
  Research: { path: "/research", icon: FlaskConical, section: "WORKSPACE" },
  Following: { path: "/following", icon: Rss, section: "CREATORS" },
  "Free Picks": { path: "/free-picks", icon: Ticket, section: "CREATORS" },
  "Premium Picks": { path: "/premium-picks", icon: Crown, section: "CREATORS" },
  "Discover Creators": { path: "/creators", icon: UserSearch, section: "CREATORS" },
  "Creator Studio": { path: "/creator-studio", icon: BadgeDollarSign, section: "CREATORS" },
  "Odds screen": { path: "/odds", icon: Compass, section: "RESEARCH" },
  Stats: { path: "/stats", icon: Trophy, section: "RESEARCH" },
  "Injury report": { path: "/injury-report", icon: HeartPulse, section: "RESEARCH" },
  "Games of the Day": { path: "/games-of-the-day", icon: Flame, section: "RESEARCH" },
  "Live games": { path: "/live-games", icon: Radio, section: "RESEARCH" },
  "Market lab": { path: "/market-lab", icon: BrainCircuit, section: "RESEARCH" },
  "Parlay builder": { path: "/parlay-builder", icon: Zap, section: "RESEARCH" },
  "Pick analysis": { path: "/pick-analysis", icon: Target, section: "RESEARCH" },
  Bankroll: { path: "/bankroll", icon: Wallet, section: "TOOLS" },
  Subscriptions: { path: "/subscriptions", icon: Crown, section: "TOOLS" },
  Account: { path: "/account", icon: CircleUser, section: "TOOLS" },
  Settings: { path: "/settings", icon: Settings2, section: "TOOLS" },
  /** Listed only for administrators; the API refuses everyone else. */
  Admin: { path: "/admin", icon: ShieldCheck, section: "TOOLS" },
};

export type Page = keyof typeof routes;

function isPage(value: string): value is Page {
  return Object.hasOwn(routes, value);
}

export const pages = Object.keys(routes).filter(isPage);
const byPath = new Map(pages.map((page) => [routes[page].path, page]));
const aliases = new Map<string, Page>([
  ...pages.map((page) => [page.toLowerCase().replaceAll(/\s+/g, "-"), page] as const),
  ["Bet tracker", "Make A Bet"], ["bet-tracker", "Make A Bet"], ["/make-a-bet", "Make A Bet"], ["/dashboard", "Overview"],
]);

export function resolvePage(value: string): Page | undefined {
  return aliases.get(value) ?? (isPage(value) ? value : undefined);
}

export function pageFromPath(path: string): Page | undefined {
  return byPath.get(path);
}

export function pageFromLocation({ hash, pathname }: Pick<Location, "hash" | "pathname">): Page {
  try {
    const legacyPage = aliases.get(decodeURIComponent(hash.slice(1)));
    if (legacyPage) { return legacyPage; }
  } catch { /* A malformed legacy hash may still have a valid pathname. */ }
  const path = normalizePath(pathname);
  return pageFromPath(path) ?? aliases.get(path) ?? (communityTarget(path) ? "Community" : "Overview");
}

/** Public links that open inside Community: /u/handle (a profile) and /p/123 (a post). */
export function communityTarget(path: string): { handle: string } | { postId: number } | null {
  const profile = /^\/u\/([a-z0-9_]{3,30})$/i.exec(normalizePath(path));
  if (profile) { return { handle: profile[1].toLowerCase() }; }
  const post = /^\/p\/(\d{1,15})$/.exec(normalizePath(path));
  return post ? { postId: Number(post[1]) } : null;
}

export function normalizePath(path: string): string {
  return path.replace(/\/+$/, "") || "/";
}
