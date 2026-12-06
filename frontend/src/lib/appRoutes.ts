import {
  BarChart3, BrainCircuit, Compass, FileSpreadsheet, Flame, FlaskConical, HeartPulse,
  LayoutDashboard, Radio, Settings2, Target, Trophy, Users, Wallet, Zap,
} from "lucide-react";

export const routes = {
  Overview: { path: "/overview", icon: LayoutDashboard, section: "WORKSPACE" },
  "Make A Bet": { path: "/bets", icon: FileSpreadsheet, section: "WORKSPACE" },
  Analytics: { path: "/analytics", icon: BarChart3, section: "WORKSPACE" },
  Community: { path: "/community", icon: Users, section: "WORKSPACE" },
  Research: { path: "/research", icon: FlaskConical, section: "WORKSPACE" },
  "Odds screen": { path: "/odds", icon: Compass, section: "RESEARCH" },
  Stats: { path: "/stats", icon: Trophy, section: "RESEARCH" },
  "Injury report": { path: "/injury-report", icon: HeartPulse, section: "RESEARCH" },
  "Games of the Day": { path: "/games-of-the-day", icon: Flame, section: "RESEARCH" },
  "Live games": { path: "/live-games", icon: Radio, section: "RESEARCH" },
  "Market lab": { path: "/market-lab", icon: BrainCircuit, section: "RESEARCH" },
  "Parlay builder": { path: "/parlay-builder", icon: Zap, section: "RESEARCH" },
  "Pick analysis": { path: "/pick-analysis", icon: Target, section: "RESEARCH" },
  Bankroll: { path: "/bankroll", icon: Wallet, section: "TOOLS" },
  Settings: { path: "/settings", icon: Settings2, section: "TOOLS" },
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
  return pageFromPath(path) ?? aliases.get(path) ?? "Overview";
}

export function normalizePath(path: string): string {
  return path.replace(/\/+$/, "") || "/";
}
