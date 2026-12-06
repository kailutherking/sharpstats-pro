import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity, ArrowDownRight, ArrowUpRight, BarChart3, Bookmark, BrainCircuit, Calculator, CircleHelp,
  Coins, Compass, FileSpreadsheet, Flame, FlaskConical, Gauge, HeartPulse, LayoutDashboard, Menu, Moon, Plus, Radio, RotateCcw, Search, Settings2, SlidersHorizontal,
  ShieldAlert, Sun, Target, Trash2, Trophy, Users, Wallet, X, Zap,
} from "lucide-react";
import { api } from "./lib/api";
import { clearLocalData, deviceIsEphemeral } from "./lib/device";
import type { Bet, Performance, Summary, User } from "./lib/types";
import type { League } from "./lib/statsTypes";
import { CurveChart, PerformanceChart } from "./components/Charts";
import { StatCard } from "./components/StatCard";
import { MarketLab } from "./components/MarketLab";
import { useNavStore } from "./lib/navStore";
import { useBetSlip } from "./lib/betSlipStore";
import type { NotificationLink, PostView } from "./lib/socialTypes";
import { NotificationCenter } from "./components/social/NotificationCenter";
import { ActivityFeed } from "./components/social/ActivityFeed";
import { SocialSettings } from "./components/social/SocialSettings";
import { BetSlip } from "./components/sim/BetSlip";
import { BankrollLedger, SimAnalytics } from "./components/sim/SimAnalytics";
import { ResearchLevelCard, ResearchLog, ResearchObjectives, RewardToasts, SessionSummary, StreakCard, useRewards } from "./components/economy/Economy";
import { BetTable, MakeABetPage } from "./pages/MakeABetPage";
import { ResearchPage } from "./pages/ResearchPage";

const StatsPage = lazy(() => import("./pages/StatsPage").then((module) => ({ default: module.StatsPage })));
const OddsPage = lazy(() => import("./pages/OddsPage").then((module) => ({ default: module.OddsPage })));
const CommunityPage = lazy(() => import("./pages/CommunityPage").then((module) => ({ default: module.CommunityPage })));
const InjuryReportPage = lazy(() => import("./pages/InjuryReportPage").then((module) => ({ default: module.InjuryReportPage })));
const GamesOfDayPage = lazy(() => import("./pages/GamesOfDayPage").then((module) => ({ default: module.GamesOfDayPage })));
const LiveGamesScreen = lazy(() => import("./pages/LiveGamesPage").then((module) => ({ default: module.LiveGamesScreen })));

type Page = "Overview" | "Make A Bet" | "Analytics" | "Community" | "Research" | "Odds screen" | "Stats" | "Injury report" | "Games of the Day" | "Live games" | "Market lab" | "Parlay builder" | "Pick analysis" | "Bankroll" | "Settings";
const navigation: Array<{ name: Page; icon: typeof LayoutDashboard; section: string }> = [
  { name: "Overview", icon: LayoutDashboard, section: "WORKSPACE" },
  { name: "Make A Bet", icon: FileSpreadsheet, section: "WORKSPACE" },
  { name: "Analytics", icon: BarChart3, section: "WORKSPACE" },
  { name: "Community", icon: Users, section: "WORKSPACE" },
  { name: "Research", icon: FlaskConical, section: "WORKSPACE" },
  { name: "Odds screen", icon: Compass, section: "RESEARCH" },
  { name: "Stats", icon: Trophy, section: "RESEARCH" },
  { name: "Injury report", icon: HeartPulse, section: "RESEARCH" },
  { name: "Games of the Day", icon: Flame, section: "RESEARCH" },
  { name: "Live games", icon: Radio, section: "RESEARCH" },
  { name: "Market lab", icon: BrainCircuit, section: "RESEARCH" },
  { name: "Parlay builder", icon: Zap, section: "RESEARCH" },
  { name: "Pick analysis", icon: Target, section: "RESEARCH" },
  { name: "Bankroll", icon: Wallet, section: "TOOLS" },
  { name: "Settings", icon: Settings2, section: "TOOLS" },
];
const LEAGUES: Array<League> = ["nba", "nfl", "mlb", "nhl", "ncaab"];
const currency = (value: number | string) => `${Number(value) < 0 ? "-" : ""}$${Math.abs(Number(value) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const percent = (value: number) => `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`;
const THEME_KEY = "sharpstats:theme";
/** Every page has a real path (`/overview`, `/bets`, …); `/` and unknown paths open the dashboard. */
const PAGE_PATHS: Record<Page, string> = {
  Overview: "/overview", "Make A Bet": "/bets", Analytics: "/analytics", Community: "/community", Research: "/research",
  "Odds screen": "/odds", Stats: "/stats", "Injury report": "/injury-report", "Games of the Day": "/games-of-the-day", "Live games": "/live-games", "Market lab": "/market-lab",
  "Parlay builder": "/parlay-builder", "Pick analysis": "/pick-analysis", Bankroll: "/bankroll", Settings: "/settings",
};
/** Old names: 1.8/2.0 hash links (#make-a-bet), stored notification links and aliases. */
const LEGACY_PAGES: Record<string, Page> = {
  "Bet tracker": "Make A Bet", "bet-tracker": "Make A Bet", "make-a-bet": "Make A Bet", "/make-a-bet": "Make A Bet", "/dashboard": "Overview",
  ...Object.fromEntries(navigation.map((item) => [item.name.toLowerCase().replaceAll(/\s+/g, "-"), item.name])),
};
function pageFromLocation(): Page {
  const hash = decodeURIComponent(window.location.hash.slice(1));
  if (hash && LEGACY_PAGES[hash]) { return LEGACY_PAGES[hash]; }
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  return navigation.find((item) => PAGE_PATHS[item.name] === path)?.name ?? LEGACY_PAGES[path] ?? "Overview";
}
/** Reads the saved theme; storage can be unavailable (private windows), so fall back to dark. */
function savedDark() {
  try { return localStorage.getItem(THEME_KEY) !== "light"; } catch { return true; }
}
function greeting(hour = new Date().getHours()) {
  return hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

function Brand() {
  return <div className="flex items-center gap-2.5"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-lime text-[#10160c]"><Activity size={20} strokeWidth={2.8} /></div><p className="font-display text-[15px] font-extrabold tracking-tight text-white">sharpstats<span className="text-lime">.</span></p></div>;
}

function App() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState<Page>(pageFromLocation);
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [dark, setDark] = useState(savedDark);
  const [helpOpen, setHelpOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const navPage = useNavStore((state) => state.page);
  const consumePage = useNavStore((state) => state.consumePage);
  const go = useNavStore((state) => state.go);
  const addToSlip = useBetSlip((state) => state.add);
  const summaryQuery = useQuery({ queryKey: ["summary"], queryFn: api.summary });
  const performanceQuery = useQuery({ queryKey: ["performance"], queryFn: api.performance });
  const betsQuery = useQuery({ queryKey: ["bets", search], queryFn: () => api.bets(search) });
  const rewards = useRewards();
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: api.profile, staleTime: 5 * 60_000 });
  const meQuery = useQuery({ queryKey: ["social-me"], queryFn: api.socialMe, staleTime: 60_000 });
  const displayName = profileQuery.data?.user.username ?? "";
  const summary = summaryQuery.data ?? null;
  const performance = performanceQuery.data ?? null;
  const bets = useMemo(() => betsQuery.data?.bets ?? [], [betsQuery.data]);
  const error = [summaryQuery.error, performanceQuery.error, betsQuery.error]
    .find((issue) => issue instanceof Error)?.message ?? "";
  const refresh = useCallback(async () => {
    await Promise.all(["summary", "performance", "bets", "rewards"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
  }, [queryClient]);

  useEffect(() => {
    const path = PAGE_PATHS[page];
    const current = window.location.pathname.replace(/\/+$/, "") || "/";
    if (current === path && !window.location.hash) { return; }
    // "/", unknown paths and old hash links are rewritten in place; real navigation adds a history entry.
    const known = Object.values(PAGE_PATHS).includes(current) && !window.location.hash;
    if (known) { window.history.pushState(null, "", path); }
    else { window.history.replaceState(null, "", path); }
    document.title = page === "Overview" ? "SharpStats" : `${page} · SharpStats`;
  }, [page]);
  useEffect(() => {
    const onPop = () => { setPage(pageFromLocation()); setMenuOpen(false); };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    try { localStorage.setItem(THEME_KEY, dark ? "dark" : "light"); } catch { /* storage unavailable */ }
  }, [dark]);
  useEffect(() => {
    // ⌘K / Ctrl+K focuses bet search, as the header hint promises.
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (searchRef.current?.offsetParent) { searchRef.current.focus(); }
        else { setPage("Make A Bet"); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (!navPage) { return; }
    setPage(LEGACY_PAGES[navPage] ?? navPage as Page);
    setMenuOpen(false);
    consumePage();
    window.scrollTo({ top: 0 });
  }, [navPage, consumePage]);

  /** Routes notification and feed links to the right page (and game, profile or post). */
  const navigate = useCallback((link: NotificationLink) => {
    const target = LEGACY_PAGES[link.page ?? ""] ?? (link.page ?? "Overview") as Page;
    if (target === "Community") { go("Community", { community: { handle: link.handle, postId: link.postId } }); }
    else if ((target === "Stats" || target === "Live games") && link.league && link.gameId) { go("Live games", { live: { league: link.league as League, gameId: link.gameId } }); }
    else { go(target); }
  }, [go]);
  /** Tailing copies a shared simulated pick onto your bet slip; the server re-prices it before you confirm. */
  const tail = useCallback((post: PostView) => {
    const leg = post.pick?.tail;
    if (!leg) { window.alert("Only open single picks placed through the bet slip can be tailed before their game starts."); return; }
    addToSlip({ key: leg.selectionId, kind: "market", sport: leg.sport as Parameters<typeof addToSlip>[0]["sport"], gameId: leg.gameId, selectionId: leg.selectionId, book: leg.book, american: leg.american, label: leg.label, event: leg.event, bookName: leg.bookName });
  }, [addToSlip]);
  const clearSlip = useBetSlip((state) => state.clear);
  /** Reset Bankroll: $500, no wagers, ledger or rewards. Favorites and preferences stay. */
  async function resetBankroll() {
    if (!window.confirm("Reset your bankroll to $500? This deletes your bets (open ones included), bankroll history and research credits. Your research level, streak, badges, favorites and preferences stay.")) { return; }
    try {
      await api.resetBankroll();
      clearSlip();
      await queryClient.invalidateQueries();
      open("Overview");
    } catch (error_) { window.alert(error_ instanceof Error ? error_.message : "Could not reset the bankroll"); }
  }
  /** Reset Application Data: delete this browser's profile on the server and every local preference. */
  async function resetApplication() {
    if (!window.confirm("Reset all SharpStats data in this browser? Your Research Bankroll, bets, research log, level and badges, favorites, community profile and preferences are deleted and a new $500 profile starts.")) { return; }
    await api.deleteProfile().catch(() => undefined);
    clearLocalData();
    queryClient.clear();
    window.location.replace(PAGE_PATHS.Overview);
  }

  const open = (target: string) => { setPage((LEGACY_PAGES[target] ?? target)); setMenuOpen(false); window.scrollTo({ top: 0 }); };
  const nav = (items: typeof navigation) => items.map((item, index) => {
    const previous = items[index - 1];
    const Icon = item.icon;
    return <div key={item.name}>{item.section !== previous?.section && <p className="mb-2 mt-7 px-3 text-[9px] font-bold tracking-[0.18em] text-[#657177]">{item.section}</p>}
      <button type="button" onClick={() => open(item.name)} aria-current={page === item.name ? "page" : undefined} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] transition ${page === item.name ? "bg-[#202b24] font-semibold text-lime" : "text-[#a2abad] hover:bg-white/4 hover:text-white"}`}><Icon size={17} strokeWidth={1.8} />{item.name}</button>
    </div>;
  });
  const balance = rewards.data?.bankroll ?? null;
  const growth = balance && balance.startingBankroll ? (balance.currentBankroll / balance.startingBankroll - 1) * 100 : 0;
  const lazyFallback = <div className="flex min-h-[240px] items-center justify-center text-lime"><Activity className="animate-pulse" /></div>;
  const section = navigation.find((item) => item.name === page)?.section;

  return <div className={dark ? "min-h-screen bg-canvas text-white" : "light-mode min-h-screen bg-[#f3f5f2] text-[#16201a]"}>
    {menuOpen && <button type="button" className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close navigation" />}
    <aside className={`fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col border-r border-line bg-[#0e1316] px-4 py-5 transition-transform lg:translate-x-0 ${menuOpen ? "translate-x-0" : "-translate-x-full"}`}>
      <div className="flex items-center justify-between px-1"><Brand /><button type="button" className="text-muted lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close"><X size={18} /></button></div>
      <button type="button" onClick={() => open("Bankroll")} className="mt-8 rounded-xl border border-line bg-[#131a1d] p-3 text-left"><div className="flex items-center justify-between"><div><p className="text-[10px] text-muted">RESEARCH BANKROLL</p><p className="mt-1.5 font-display text-xl font-bold">{balance ? currency(balance.currentBankroll) : "—"}</p></div><div className="rounded-lg bg-lime/10 p-2 text-lime"><Wallet size={17} /></div></div><p className="mt-3 text-[10px] text-muted">{balance ? `${currency(balance.available)} available` : "Loading…"}</p></button>
      <nav className="scrollbar-hide mt-2 min-h-0 flex-1 overflow-y-auto">{nav(navigation)}</nav>
      <button type="button" onClick={() => open("Research")} className="mt-4 rounded-xl border border-[#34412a] bg-[#1a2118] p-3.5 text-left"><div className="flex items-center gap-2 text-lime"><Coins size={15} /><span className="text-xs font-semibold">Today&apos;s research</span></div><p className="mt-2 text-[11px] leading-relaxed text-[#a2ad9b]">{rewards.data ? `${rewards.data.session.done}/${rewards.data.session.total} objectives · ${rewards.data.streak.current}-day streak · +${currency(rewards.data.earnedToday)} credits` : "Complete research objectives to earn credits."}</p></button>
    </aside>
    <main className="min-h-screen lg:ml-[248px]">
      <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-line bg-[#0b0f12]/90 px-4 backdrop-blur-xl sm:px-7 lg:px-9">
        <div className="flex items-center gap-3"><button type="button" onClick={() => setMenuOpen(true)} className="text-muted lg:hidden" aria-label="Open menu"><Menu size={20} /></button><div className="hidden items-center gap-2 text-xs text-muted sm:flex"><span>{section === "RESEARCH" ? "Research" : section === "TOOLS" ? "Tools" : "Workspace"}</span><span className="text-[#4d595e]">/</span><span className="font-medium text-white">{page}</span></div><h1 className="font-display text-sm font-bold sm:hidden">{page}</h1></div>
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="relative hidden w-52 md:block"><Search className="absolute left-3 top-2.5 text-muted" size={15} /><input ref={searchRef} value={search} onChange={(e) => { setSearch(e.target.value); if (e.target.value && page !== "Make A Bet") { setPage("Make A Bet"); } }} placeholder="Search your bets..." aria-label="Search your bets" className="w-full rounded-lg border border-line bg-[#11171b] py-2 pl-9 pr-12 text-xs outline-hidden focus:border-[#536048]" /><kbd className="absolute right-2 top-2 rounded-sm border border-line px-1 text-[9px] text-muted">⌘ K</kbd></div>
          <button type="button" onClick={() => setDark(!dark)} className="rounded-lg p-2 text-muted hover:bg-white/5 hover:text-white" aria-label="Toggle theme">{dark ? <Sun size={17} /> : <Moon size={17} />}</button>
          <NotificationCenter onNavigate={navigate} />
          <ProfileMenu initial={(displayName || "S").slice(0, 1).toUpperCase()} label={meQuery.data ? `@${meQuery.data.handle}` : displayName} dark={dark} onTheme={() => setDark(!dark)} onGo={open} onCommunity={() => go("Community", { community: { tab: "profile" } })} onResetBankroll={() => void resetBankroll()} onResetAll={() => void resetApplication()} />
        </div>
      </header>
      {deviceIsEphemeral && <div className="mx-4 mt-4 rounded-xl border border-amber-900/50 bg-amber-950/20 px-4 py-3 text-xs text-amber-200 sm:mx-8">This browser isn&apos;t saving site data (private window or blocked storage), so your bankroll and bets last only until you close this tab.</div>}
      {error && <div className="mx-4 mt-4 rounded-xl border border-rose-900/60 bg-rose-950/30 px-4 py-3 text-sm text-rose-300 sm:mx-8">{error} <button type="button" onClick={() => void refresh()} className="ml-2 underline">Retry</button></div>}
      <div className="mx-auto max-w-[1500px] px-4 pb-24 pt-6 sm:px-7 sm:pt-8 lg:px-9 lg:pb-8">
        {page === "Overview" && <Overview name={displayName} summary={summary} bets={bets} rewards={rewards.data} growth={growth} onGo={open} onTail={tail} onProfile={(handle) => go("Community", { community: { handle } })} onProfileBadges={() => go("Community", { community: { tab: "profile" } })} />}
        {page === "Make A Bet" && <MakeABetPage bets={bets} search={search} setSearch={setSearch} />}
        {page === "Analytics" && <Analytics performance={performance} summary={summary} onGo={open} />}
        {page === "Community" && <Suspense fallback={lazyFallback}><CommunityPage myHandle={meQuery.data?.handle ?? null} onTail={tail} /></Suspense>}
        {page === "Research" && <ResearchPage onGo={open} />}
        {page === "Odds screen" && <Suspense fallback={lazyFallback}><OddsPage /></Suspense>}
        {page === "Stats" && <Suspense fallback={lazyFallback}><StatsPage /></Suspense>}
        {page === "Injury report" && <Suspense fallback={lazyFallback}><InjuryReportPage /></Suspense>}
        {page === "Games of the Day" && <Suspense fallback={lazyFallback}><GamesOfDayPage /></Suspense>}
        {page === "Live games" && <Suspense fallback={lazyFallback}><LiveGamesScreen /></Suspense>}
        {page === "Market lab" && <MarketLab />}
        {page === "Parlay builder" && <ParlayBuilder onSlip={() => open("Make A Bet")} />}
        {page === "Pick analysis" && <PickAnalysis bankroll={balance?.available ?? 0} />}
        {page === "Bankroll" && <BankrollPage summary={summary} refresh={refresh} />}
        {page === "Settings" && <SettingsPage user={profileQuery.data?.user ?? null} onUpdated={(next) => queryClient.setQueryData(["profile"], { user: next })} onResetBankroll={() => void resetBankroll()} onResetAll={() => void resetApplication()} />}
        <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-line py-5 text-[10px] text-[#69757a] sm:pr-32"><span>© {new Date().getFullYear()} SharpStats Pro · Sports research and betting intelligence. The Research Bankroll is a virtual balance for tracking decisions: no real money, no withdrawals.</span><span className="flex items-center gap-3"><button type="button" onClick={() => setHelpOpen(true)} className="hover:text-white"><CircleHelp size={13} className="inline" /> Help center</button><button type="button" onClick={() => open("Settings")} className="hover:text-white">Preferences</button></span></footer>
      </div>
    </main>
    <nav aria-label="Quick navigation" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-[#0e1316]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
      {([["Overview", LayoutDashboard, "Home"], ["Make A Bet", FileSpreadsheet, "Bet"], ["Live games", Radio, "Live"], ["Research", FlaskConical, "Research"], ["Community", Users, "Community"]] as const).map(([name, Icon, label]) => (
        <button key={name} type="button" onClick={() => open(name)} aria-current={page === name ? "page" : undefined} className={`flex min-h-[56px] flex-col items-center justify-center gap-1 text-[10px] ${page === name ? "text-lime" : "text-muted"}`}><Icon size={19} strokeWidth={1.8} />{label}</button>
      ))}
    </nav>
    <BetSlip />
    <RewardToasts />
    {helpOpen && <HelpCenter onClose={() => setHelpOpen(false)} onGo={(target) => { setHelpOpen(false); open(target); }} />}
  </div>;
}

/** Live and scheduled games across every league today (from the live game feeds). */
function useGamesToday() {
  return useQuery({
    queryKey: ["games-today"],
    queryFn: async () => {
      const results = await Promise.allSettled(LEAGUES.map((league) => api.liveGames(league)));
      return results.reduce((total, result) => result.status === "fulfilled"
        ? { live: total.live + result.value.counts.live, upcoming: total.upcoming + result.value.counts.pregame }
        : total, { live: 0, upcoming: 0 });
    },
    staleTime: 60_000,
    refetchInterval: 120_000,
  });
}

function Overview({ name, summary, bets, rewards, growth, onGo, onTail, onProfile, onProfileBadges }: {
  name: string; summary: Summary | null; bets: Array<Bet>; rewards: ReturnType<typeof useRewards>["data"]; growth: number;
  onGo: (page: string) => void; onTail: (post: PostView) => void; onProfile: (handle: string) => void; onProfileBadges: () => void;
}) {
  const games = useGamesToday();
  const setOpen = useBetSlip((state) => state.setOpen);
  const ledger = useQuery({ queryKey: ["bankroll-history"], queryFn: api.bankrollHistory });
  const balance = rewards?.bankroll;
  const hasHistory = Boolean(summary && summary.settled_bets > 0);
  const unit = Number(summary?.bankroll.unit_size ?? 10) || 10;
  const curve = useMemo(() => {
    const rows = [...(ledger.data?.transactions ?? [])].reverse();
    if (!rows.length) { return []; }
    const start = { label: "Start", value: ledger.data?.bankroll.startingBankroll ?? 500 };
    return [start, ...rows.map((row) => ({ label: new Date(row.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }), value: row.balanceAfter }))];
  }, [ledger.data]);
  return <section>
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-[30px]">{greeting()}{name ? `, ${name.split(" ")[0]}` : ""}</h2><p className="mt-1.5 text-sm text-muted">Work through today&apos;s research objectives, then test your reads with your Research Bankroll.</p></div><button type="button" onClick={() => { onGo("Make A Bet"); setOpen(true); }} className="flex items-center gap-2 rounded-xl bg-lime px-4 py-2.5 text-xs font-bold text-[#11170c] transition hover:bg-[#d4ff85]"><Plus size={16} />Place Bet</button></div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      <StatCard title="Current bankroll" value={balance ? currency(balance.currentBankroll) : "—"} note={balance ? `${currency(balance.available)} available · ${percent(growth)} since start` : "Loading…"} icon={<Wallet size={18} />} positive={growth >= 0} />
      <StatCard title="Open bets" value={balance ? String(balance.pendingBets) : "—"} note={balance?.pendingBets ? `${currency(balance.exposure)} at risk · pays ${currency(balance.potentialPayout)}` : "No open bets"} icon={<FileSpreadsheet size={18} />} />
      <StatCard title="Research credits today" value={rewards ? `+${currency(rewards.earnedToday)}` : "—"} note={rewards ? `${rewards.session.actionsToday} research action${rewards.session.actionsToday === 1 ? "" : "s"} · P/L today ${currency(summary?.daily_pl ?? 0)}` : "Loading…"} icon={<Coins size={18} />} positive />
      <StatCard title="Live games available" value={games.data ? String(games.data.live + games.data.upcoming) : "—"} note={games.data ? (games.data.live || games.data.upcoming ? `${games.data.live} live now · ${games.data.upcoming} still to start` : "No games left today") : "Checking today's slate…"} icon={<Radio size={18} />} />
    </div>
    <ResearchShortcuts onGo={onGo} />
    <GamesOfDayWidget onGo={onGo} />
    <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(280px,1fr)]">
      <div className="rounded-2xl border border-line bg-panel p-4 sm:p-5"><div className="mb-4 flex items-center justify-between"><div><div className="flex items-center gap-2"><Target size={16} className="text-lime" /><p className="text-sm font-semibold">Daily research objectives</p></div><p className="mt-1 text-[11px] text-muted">A pre-game research workflow. Each step earns research credits and XP.</p></div><button type="button" onClick={() => onGo("Research")} className="text-[11px] font-semibold text-lime">Research hub <span>→</span></button></div><ResearchObjectives rewards={rewards} onGo={onGo} /></div>
      <div className="space-y-3 rounded-2xl border border-line bg-panel p-4 sm:p-5">
        <div><p className="text-sm font-semibold">Your research progress</p><p className="mt-1 text-[11px] text-muted">{rewards ? `${rewards.researchActions.toLocaleString()} research actions logged · ${currency(rewards.lifetimeEarned)} in research credits` : "Loading…"}</p></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2"><ResearchLevelCard rewards={rewards} onProfile={onProfileBadges} /><StreakCard rewards={rewards} /></div>
        {rewards && <SessionSummary rewards={rewards} />}
        {rewards && <div className="overflow-hidden rounded-xl border border-line"><p className="border-b border-line px-5 py-2.5 text-[10px] font-bold uppercase tracking-wider text-muted">Research log</p><ResearchLog rewards={rewards} limit={4} /></div>}
      </div>
    </div>
    <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(280px,1fr)]">
      <div className="rounded-2xl border border-line bg-panel p-4 sm:p-5"><p className="text-sm font-semibold">Bankroll growth</p><p className="mb-4 mt-1 text-[11px] text-muted">Available balance after every research credit, stake and payout</p><CurveChart id="overviewBankroll" name="Available" points={curve} empty="Your bankroll chart starts with your first research credit or bet." /></div>
      <div className="rounded-2xl border border-line bg-panel p-4 sm:p-5"><div className="flex items-center justify-between"><div><p className="text-sm font-semibold">Performance</p><p className="mt-1 text-[11px] text-muted">From your graded bets</p></div><BarChart3 size={16} className="text-lime" /></div>
        {hasHistory && summary ? <div className="mt-5 grid grid-cols-2 gap-3">
          <MiniStat label="ROI" value={percent(summary.roi)} tone={summary.roi >= 0 ? "text-lime" : "text-rose-400"} />
          <MiniStat label="Win rate" value={`${summary.win_rate.toFixed(1)}%`} note={`${summary.wins}-${Number(summary.decisions) - Number(summary.wins)}`} />
          <MiniStat label="Units" value={`${Number(summary.total_pl) / unit >= 0 ? "+" : ""}${(Number(summary.total_pl) / unit).toFixed(1)}u`} tone={Number(summary.total_pl) >= 0 ? "text-lime" : "text-rose-400"} note={`${currency(unit)} unit`} />
          <MiniStat label="Net profit" value={currency(summary.total_pl)} tone={Number(summary.total_pl) >= 0 ? "text-lime" : "text-rose-400"} />
        </div> : <EmptyPanel title="No betting history yet" body="Your ROI, win rate and units appear once your first bet is graded." action="Place your first bet" onAction={() => onGo("Make A Bet")} />}
        {hasHistory && <button type="button" onClick={() => onGo("Analytics")} className="mt-4 w-full rounded-lg border border-line py-2.5 text-xs font-semibold text-lime hover:bg-white/3">Explore analytics</button>}
      </div>
    </div>
    <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(280px,1fr)]">
      <div className="overflow-hidden rounded-2xl border border-line bg-panel"><div className="flex items-center justify-between border-b border-line px-4 py-4 sm:px-5"><div><p className="text-sm font-semibold">Recent bets</p><p className="mt-1 text-[11px] text-muted">Your latest bets</p></div><button type="button" onClick={() => onGo("Make A Bet")} className="text-[11px] font-semibold text-lime">Make A Bet <span>→</span></button></div><BetTable bets={bets.slice(0, 5)} empty="No bets placed yet. Test your first read on Make A Bet." /></div>
      <div className="rounded-2xl border border-line bg-panel p-4 sm:p-5"><div className="mb-4 flex items-center justify-between"><div><p className="text-sm font-semibold">Activity</p><p className="mt-1 text-[11px] text-muted">Picks, injury news and line moves</p></div><button type="button" onClick={() => onGo("Community")} className="text-[11px] font-semibold text-lime">Open feed <span>→</span></button></div><ActivityFeed compact onProfile={onProfile} onTail={onTail} onMore={() => onGo("Community")} /></div>
    </div>
  </section>;
}

function MiniStat({ label, value, note, tone = "text-white" }: { label: string; value: string; note?: string; tone?: string }) {
  return <div className="rounded-xl border border-line bg-[#0e1416] p-3"><p className="text-[9px] uppercase tracking-wider text-muted">{label}</p><p className={`mt-1 font-display text-lg font-bold ${tone}`}>{value}</p>{note && <p className="text-[10px] text-muted">{note}</p>}</div>;
}
function EmptyPanel({ title, body, action, onAction }: { title: string; body: string; action?: string; onAction?: () => void }) {
  return <div className="mt-5 rounded-xl border border-dashed border-line p-5 text-center"><p className="text-sm font-semibold text-white">{title}</p><p className="mx-auto mt-1 max-w-xs text-[11px] leading-relaxed text-muted">{body}</p>{action && onAction && <button type="button" onClick={onAction} className="mt-3 rounded-lg bg-lime px-3 py-2 text-[11px] font-bold text-[#11170c]">{action}</button>}</div>;
}

function Analytics({ performance, summary, onGo }: { performance: Performance | null; summary: Summary | null; onGo: (page: string) => void }) {
  const hasHistory = Boolean(summary && summary.settled_bets > 0);
  const unit = Number(summary?.bankroll.unit_size ?? 10) || 10;
  const groups = [{ title: "By sport", data: performance?.bySport ?? [] }, { title: "By sportsbook", data: performance?.byBook ?? [] }, { title: "By bet type", data: performance?.byType ?? [] }, { title: "By league", data: performance?.byLeague ?? [] }];
  if (summary && !hasHistory) {return <section><PageHeading eyebrow="PERFORMANCE" title="Analytics" subtitle="Find the patterns behind your results." />
    <div className="rounded-2xl border border-line bg-panel p-5"><EmptyPanel title="No betting history yet" body={summary.active_bets !== "0" ? `You have ${summary.active_bets} open bet${summary.active_bets === "1" ? "" : "s"}. Analytics fill in as they're graded from final scores.` : "Place bets on Make A Bet. ROI, win rate, units, streaks and your best markets appear as they're graded."} action="Go to Make A Bet" onAction={() => onGo("Make A Bet")} /></div>
  </section>;}
  const best = (group: Summary["best_sport"]) => group ? `${group.name} · ${currency(group.profit_loss)}` : "—";
  const losses = Number(summary?.decisions ?? 0) - Number(summary?.wins ?? 0);
  return <section><PageHeading eyebrow="PERFORMANCE" title="Analytics" subtitle="Every number comes from your graded bets." />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <MetricTile label="ROI" value={percent(summary?.roi ?? 0)} icon={<Activity size={17} />} note={`${currency(summary?.settled_stake ?? 0)} settled stake`} />
      <MetricTile label="Win rate" value={`${(summary?.win_rate ?? 0).toFixed(1)}%`} icon={<Target size={17} />} note={`${summary?.wins ?? 0}-${losses} record · ${summary?.settled_bets ?? 0} graded`} />
      <MetricTile label="Units won/lost" value={`${Number(summary?.total_pl ?? 0) / unit >= 0 ? "+" : ""}${(Number(summary?.total_pl ?? 0) / unit).toFixed(2)}u`} icon={<Gauge size={17} />} note={`${currency(summary?.total_pl ?? 0)} at ${currency(unit)} per unit`} />
      <MetricTile label="Longest win streak" value={String(summary?.longest_win_streak ?? 0)} icon={<Trophy size={17} />} note={summary?.current_streak ? `Current: ${summary.current_streak.length} ${summary.current_streak.type === "win" ? "win" : "loss"}${summary.current_streak.length === 1 ? "" : summary.current_streak.type === "win" ? "s" : "es"}` : "No streak yet"} />
      <MetricTile label="Best sport" value={summary?.best_sport?.name ?? "—"} icon={<Trophy size={17} />} note={best(summary?.best_sport ?? null)} />
      <MetricTile label="Best market" value={summary?.best_market?.name ?? "—"} icon={<BarChart3 size={17} />} note={best(summary?.best_market ?? null)} />
      <MetricTile label="Best sportsbook" value={summary?.best_sportsbook?.name ?? "—"} icon={<Compass size={17} />} note={best(summary?.best_sportsbook ?? null)} />
      <MetricTile label="Closing line value" value={percent(Number(summary?.clv_pct ?? 0))} icon={<ShieldAlert size={17} />} note="Average vs closing price" />
      <MetricTile label="Biggest win" value={summary?.biggest_win ? `+${currency(summary.biggest_win.amount)}` : "—"} icon={<ArrowUpRight size={17} />} note={summary?.biggest_win?.event ?? "No wins yet"} />
      <MetricTile label="Biggest loss" value={summary?.biggest_loss ? currency(summary.biggest_loss.amount) : "—"} icon={<ArrowDownRight size={17} />} note={summary?.biggest_loss?.event ?? "No losses yet"} />
      <MetricTile label="Net profit" value={currency(summary?.total_pl ?? 0)} icon={<Wallet size={17} />} note={`This month ${currency(summary?.monthly_pl ?? 0)}`} />
      <MetricTile label="Open risk" value={currency(summary?.risk_exposure ?? 0)} icon={<ShieldAlert size={17} />} note={`${summary?.active_bets ?? 0} open bets`} />
    </div>
    <div className="mt-4 rounded-2xl border border-line bg-panel p-5"><h3 className="text-sm font-semibold">Profit trajectory</h3><div className="mt-5"><PerformanceChart performance={performance} period="monthly" /></div></div>
    <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-4">{groups.map((group) => <div key={group.title} className="rounded-2xl border border-line bg-panel p-5"><h3 className="text-sm font-semibold">{group.title}</h3><div className="mt-4 space-y-4">{group.data.length ? group.data.map((item) => <div key={item.name}><div className="flex justify-between text-xs"><span>{item.name}</span><span className={Number(item.profit_loss) >= 0 ? "text-lime" : "text-rose-400"}>{currency(item.profit_loss)}</span></div><div className="mt-1.5 flex justify-between text-[10px] text-muted"><span>{item.decisions} decisions</span><span>{Number(item.decisions) ? `${(Number(item.wins) / Number(item.decisions) * 100).toFixed(0)}% win rate` : "—"}</span></div></div>) : <p className="text-xs text-muted">No graded bets in this group.</p>}</div></div>)}</div>
    <SimAnalytics />
  </section>;
}

function MetricTile({ label, value, icon, note }: { label: string; value: string; icon: ReactNode; note?: string }) {
  return <div className="rounded-2xl border border-line bg-panel p-5"><div className="flex justify-between text-muted"><span className="text-xs">{label}</span><span className="text-lime">{icon}</span></div><p className="mt-4 truncate font-display text-2xl font-bold">{value}</p>{note && <p className="mt-1 truncate text-[10px] text-muted">{note}</p>}</div>;
}
function PageHeading({ eyebrow, title, subtitle, action }: { eyebrow: string; title: string; subtitle: string; action?: ReactNode }) {
  return <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 text-[10px] font-bold tracking-[0.17em] text-lime">{eyebrow}</p><h2 className="font-display text-2xl font-extrabold">{title}</h2><p className="mt-1.5 text-sm text-muted">{subtitle}</p></div>{action}</div>;
}

function ParlayBuilder({ onSlip }: { onSlip: () => void }) {
  const [picks, setPicks] = useState([{ event: "", odds: "" }, { event: "", odds: "" }]);
  const [stake, setStake] = useState("25");
  const validOdds = picks.map((pick) => Number(pick.odds)).filter((odds) => odds > 1);
  const combined = validOdds.reduce((total, odds) => total * odds, 1);
  const implied = combined > 1 ? 1 / combined * 100 : 0;
  return <section><PageHeading eyebrow="RESEARCH" title="Parlay builder" subtitle="Work out the math of any parlay before you build it on the bet slip." /><div className="grid gap-4 lg:grid-cols-[1.3fr_0.7fr]"><div className="rounded-2xl border border-line bg-panel p-5"><div className="mb-5 flex items-center justify-between"><div><p className="text-sm font-semibold">Legs</p><p className="mt-1 text-[11px] text-muted">Enter decimal odds for each leg.</p></div><button type="button" onClick={() => setPicks([...picks, { event: "", odds: "" }])} className="flex items-center gap-1 text-xs text-lime"><Plus size={14} />Add leg</button></div><div className="space-y-3">{picks.map((pick, index) => <div key={index} className="grid grid-cols-[1fr_110px_32px] gap-2"><input value={pick.event} onChange={(e) => setPicks(picks.map((p, i) => i === index ? { ...p, event: e.target.value } : p))} placeholder={`Leg ${index + 1} · selection (optional)`} aria-label={`Leg ${index + 1} selection`} className="rounded-lg border border-line bg-[#0c1114] px-3 py-2.5 text-xs outline-hidden focus:border-lime" /><input value={pick.odds} onChange={(e) => setPicks(picks.map((p, i) => i === index ? { ...p, odds: e.target.value } : p))} placeholder="Odds" aria-label={`Leg ${index + 1} decimal odds`} type="number" min="1.01" step="0.01" className="rounded-lg border border-line bg-[#0c1114] px-3 py-2.5 text-xs outline-hidden focus:border-lime" /><button type="button" onClick={() => setPicks(picks.filter((_, i) => i !== index))} disabled={picks.length <= 2} className="flex items-center justify-center text-muted hover:text-rose-400 disabled:opacity-30" aria-label={`Remove leg ${index + 1}`}><X size={15} /></button></div>)}</div></div><div className="rounded-2xl border border-line bg-panel p-5"><p className="text-sm font-semibold">Parlay summary</p><label className="mt-5 block text-xs text-muted">Stake ($)<input value={stake} onChange={(e) => setStake(e.target.value)} type="number" min="0" className="mt-2 w-full rounded-lg border border-line bg-[#0c1114] px-3 py-2.5 text-sm text-white outline-hidden focus:border-lime" /></label><div className="my-5 space-y-4 border-y border-line py-5"><SummaryRow label="Combined odds" value={combined > 1 ? combined.toFixed(2) : "—"} /><SummaryRow label="Implied probability" value={implied ? `${implied.toFixed(1)}%` : "—"} /><SummaryRow label="Potential payout" value={combined > 1 ? currency(Number(stake) * combined) : "—"} /><SummaryRow label="Potential profit" value={combined > 1 ? currency(Number(stake) * (combined - 1)) : "—"} /></div><button type="button" onClick={onSlip} className="mb-4 w-full rounded-lg bg-lime py-2.5 text-xs font-bold text-[#11170c]">Build it on Make A Bet</button><p className="text-[10px] leading-relaxed text-muted">Assumes independent legs. To place a parlay with your bankroll, add two or more live prices on Make A Bet or the Odds screen and switch the slip to Parlay; the slip prices it from current lines.</p></div></div></section>;
}
function SummaryRow({ label, value }: { label: string; value: string }) { return <div className="flex justify-between text-xs"><span className="text-muted">{label}</span><span className="font-semibold">{value}</span></div>; }

function PickAnalysis({ bankroll }: { bankroll: number }) {
  const [odds, setOdds] = useState("1.91");
  const [probability, setProbability] = useState("55");
  const [kellyFraction, setKellyFraction] = useState("0.25");
  const decimalOdds = Number(odds);
  const winProb = Math.max(0, Math.min(1, Number(probability) / 100 || 0));
  const implied = decimalOdds > 1 ? 1 / decimalOdds * 100 : 0;
  const edge = winProb * 100 - implied;
  const ev = decimalOdds > 1 ? winProb * (decimalOdds - 1) - (1 - winProb) : 0;
  const fullKelly = decimalOdds > 1 ? Math.max(0, (winProb * decimalOdds - 1) / (decimalOdds - 1)) : 0;
  const stakePercent = fullKelly * Number(kellyFraction);
  return <section><PageHeading eyebrow="RESEARCH" title="Pick analysis" subtitle="Estimate value and size a wager against your available bankroll." /><div className="grid gap-4 lg:grid-cols-[1fr_1fr]"><div className="rounded-2xl border border-line bg-panel p-5 sm:p-6"><h3 className="text-sm font-semibold">Your estimate</h3><div className="mt-5 space-y-5"><label className="block text-xs text-muted">Decimal odds<div className="mt-2 flex items-center gap-3"><input type="number" min="1.01" step="0.01" value={odds} onChange={(e) => setOdds(e.target.value)} className="w-full rounded-lg border border-line bg-[#0c1114] px-3 py-3 text-sm text-white outline-hidden focus:border-lime" /><span className="text-[10px]">e.g. 1.91</span></div></label><label className="block text-xs text-muted">Estimated win probability<div className="mt-2 flex items-center gap-3"><input type="number" min="0" max="100" step="0.1" value={probability} onChange={(e) => setProbability(e.target.value)} className="w-full rounded-lg border border-line bg-[#0c1114] px-3 py-3 text-sm text-white outline-hidden focus:border-lime" /><span className="text-xs">%</span></div></label><div className="text-xs text-muted">Kelly sizing<div className="mt-2 grid grid-cols-3 gap-2">{[["0.25", "Quarter Kelly"], ["0.5", "Half Kelly"], ["1", "Full Kelly"]].map(([value, label]) => <button key={value} type="button" onClick={() => setKellyFraction(value)} className={`rounded-lg border p-2.5 text-[10px] ${kellyFraction === value ? "border-lime bg-lime/10 text-lime" : "border-line text-muted"}`}>{label}</button>)}</div></div></div></div><div className="rounded-2xl border border-line bg-panel p-5 sm:p-6"><div className="flex items-center gap-2"><Calculator size={16} className="text-lime" /><h3 className="text-sm font-semibold">Analysis results</h3></div><div className="mt-6 grid grid-cols-2 gap-3"><MetricTile label="Implied probability" value={`${implied.toFixed(1)}%`} icon={<Compass size={16} />} /><MetricTile label="Your edge" value={percent(edge)} icon={<Target size={16} />} /><MetricTile label="Expected value / $1" value={currency(ev)} icon={<Activity size={16} />} /><MetricTile label="Kelly stake" value={currency(bankroll * stakePercent)} icon={<Wallet size={16} />} /></div><div className="mt-4 rounded-xl border border-line bg-[#0c1114] p-4"><div className="flex justify-between text-xs"><span className="text-muted">Recommended stake ({(stakePercent * 100).toFixed(1)}% of {currency(bankroll)} available)</span><span className="font-semibold">{currency(bankroll * stakePercent)}</span></div><div className="mt-3 h-1.5 rounded-full bg-[#252e31]"><div className="h-full rounded-full bg-lime" style={{ width: `${Math.min(100, stakePercent * 100 * 5)}%` }} /></div></div><p className="mt-4 text-[10px] leading-relaxed text-muted">Kelly sizing is highly sensitive to probability estimates. Fractional Kelly reduces volatility; no model guarantees profit.</p></div></div></section>;
}

function BankrollPage({ summary, refresh }: { summary: Summary | null; refresh: () => Promise<void> }) {
  const [unit, setUnit] = useState(String(summary?.bankroll.unit_size ?? 10));
  const [edited, setEdited] = useState(false);
  const [message, setMessage] = useState("");
  const rewards = useRewards();
  const balance = rewards.data?.bankroll;
  // The summary can arrive after this page mounts; show the saved unit (not a placeholder) until the user edits.
  useEffect(() => { if (!edited && summary) { setUnit(String(summary.bankroll.unit_size)); } }, [summary, edited]);
  async function save() {
    try { await api.saveBankroll({ unit_size: unit }); setEdited(false); setMessage("Unit size saved."); await refresh(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not save unit size"); }
  }
  return <section><PageHeading eyebrow="MONEY MANAGEMENT" title="Research Bankroll" subtitle="Track how your research-backed decisions perform: a $500 start, plus research credits and bet results. A virtual balance: no real money is ever at risk." />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <MetricTile label="Current bankroll" value={balance ? currency(balance.currentBankroll) : "—"} icon={<Wallet size={17} />} note={balance ? `${currency(balance.available)} available` : ""} />
      <MetricTile label="Starting bankroll" value={currency(balance?.startingBankroll ?? 500)} icon={<ArrowUpRight size={17} />} note="Every profile starts here" />
      <MetricTile label="Research credits" value={currency(summary?.rewards_earned ?? 0)} icon={<Coins size={17} />} note="Earned through research, all time" />
      <MetricTile label="Betting P/L" value={currency(summary?.total_pl ?? 0)} icon={<BarChart3 size={17} />} note={balance?.exposure ? `${currency(balance.exposure)} in open bets` : "No open bets"} />
    </div>
    <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr]">
      <div className="rounded-2xl border border-line bg-panel p-5"><h3 className="text-sm font-semibold">Unit size</h3><p className="mt-1 text-xs text-muted">The stake that counts as one unit in your analytics and bet sizing.</p><label className="mt-5 block text-xs text-muted">Unit size ($)<input value={unit} onChange={(e) => { setEdited(true); setUnit(e.target.value); }} type="number" min="0.01" step="0.01" className="mt-2 w-full rounded-lg border border-line bg-[#0c1114] px-3 py-2.5 text-sm text-white outline-hidden focus:border-lime" /></label><p className="mt-2 text-[10px] text-muted">{balance && Number(unit) > 0 ? `${(Number(unit) / Math.max(balance.currentBankroll, 1) * 100).toFixed(1)}% of your current bankroll` : ""}</p><div className="mt-4 flex items-center justify-between"><span className="text-xs text-muted">{message}</span><button type="button" onClick={() => void save()} className="rounded-lg bg-lime px-4 py-2 text-xs font-bold text-[#11170c]">Save unit size</button></div></div>
      <div className="rounded-2xl border border-line bg-panel p-5"><h3 className="text-sm font-semibold">How your bankroll moves</h3><ul className="mt-3 space-y-2 text-[11px] leading-relaxed text-muted"><li>• <span className="text-white">Research credits</span> add funds as you complete research: live games, injury reports, line movement, price comparisons, team trends and props (see Research).</li><li>• <span className="text-white">Placing a bet</span> reserves the stake; it shows as open exposure until graded.</li><li>• <span className="text-white">Grading</span> pays winnings (stake plus profit), returns pushes and keeps losses, from final scores.</li><li>• Bets that can&apos;t be graded can be refunded. Results can&apos;t be entered by hand.</li></ul><p className="mt-4 text-[10px] text-muted">Keep single wagers to a small share of the bankroll; Pick analysis suggests Kelly-based sizes.</p></div>
    </div>
    <BankrollLedger />
  </section>;
}

const HELP_TOPICS: Array<{ page: Page; title: string; body: string }> = [
  { page: "Games of the Day", title: "Games of the Day", body: "Each league's best game and best bets (overall, underdog, total, player prop, same game parlay) from live odds, stats, injuries and line movement." },
  { page: "Research", title: "Research objectives and credits", body: "Six daily objectives that follow a pre-game workflow. Each research action earns credits for your Research Bankroll and XP toward your research level." },
  { page: "Make A Bet", title: "Test your reads", body: "Tap a real line to add it to the slip, set a stake and confirm. Bets are graded automatically from final scores." },
  { page: "Live games", title: "Follow today's games", body: "Scores, win probability, live lines and player prop trackers for NBA, NFL, MLB, NHL and NCAAB." },
  { page: "Odds screen", title: "Shop lines and find value", body: "Compare sportsbooks, line movement, +EV and arbitrage scans, props and alerts." },
  { page: "Stats", title: "Research players and teams", body: "League leaders, player and team tables, profiles, comparisons and favorites." },
  { page: "Injury report", title: "Injury impact", body: "Every listed injury with estimated betting impact and team health." },
  { page: "Analytics", title: "Your results", body: "ROI, win rate, units, streaks, biggest win and loss, and your best sport, market and sportsbook." },
  { page: "Community", title: "Share picks", body: "Share pending bets as picks, tail other bettors onto your slip, follow and climb leaderboards." },
];

function HelpCenter({ onClose, onGo }: { onClose: () => void; onGo: (page: Page) => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { onClose(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs" onClick={onClose}>
    <div role="dialog" aria-modal="true" aria-labelledby="help-title" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-panel p-5 sm:p-7" onClick={(event) => event.stopPropagation()}>
      <div className="mb-5 flex items-center justify-between"><div><p className="text-xs text-lime">HELP CENTER</p><h2 id="help-title" className="mt-1 font-display text-xl font-bold">How SharpStats works</h2></div><button type="button" onClick={onClose} className="rounded-lg p-2 text-muted hover:bg-white/5 hover:text-white" aria-label="Close"><X size={18} /></button></div>
      <div className="mb-4 rounded-xl border border-[#34412a] bg-[#1a2118] p-3 text-[11px] leading-relaxed text-[#a2ad9b]"><p className="font-semibold text-lime">Research Bankroll</p><p className="mt-1">Every profile starts with $500 and earns research credits by reviewing games, injuries, line movement and prices. Use it to track how your decisions and strategies perform over time. It&apos;s a virtual balance: it can&apos;t be bought or withdrawn.</p></div>
      <div className="grid gap-2 sm:grid-cols-2">{HELP_TOPICS.map((topic) => <button key={topic.page} type="button" onClick={() => onGo(topic.page)} className="rounded-xl border border-line bg-[#0e1416] p-3 text-left hover:border-[#536048]"><p className="text-xs font-semibold text-white">{topic.title}</p><p className="mt-1 text-[11px] leading-relaxed text-muted">{topic.body}</p><p className="mt-2 text-[10px] font-semibold text-lime">Open {topic.page} →</p></button>)}</div>
      <div className="mt-4 rounded-xl border border-line bg-[#0e1416] p-3 text-[11px] text-muted"><p className="font-semibold text-white">Shortcuts</p><p className="mt-1"><kbd className="rounded-sm border border-line px-1">⌘ K</kbd> / <kbd className="rounded-sm border border-line px-1">Ctrl K</kbd> search your bets · <kbd className="rounded-sm border border-line px-1">Esc</kbd> close dialogs</p></div>
      <div className="mt-3 rounded-xl border border-amber-900/50 bg-amber-950/20 p-3 text-[11px] leading-relaxed text-muted"><p className="font-semibold text-amber-300">If you bet for real</p><p className="mt-1">SharpStats is a research tool, not financial advice. If gambling stops being fun, call or text 1-800-GAMBLER (US) or visit <a href="https://www.ncpgambling.org" target="_blank" rel="noreferrer" className="text-lime underline">ncpgambling.org</a>.</p></div>
    </div>
  </div>;
}

/** Avatar menu: there are no accounts, so it holds settings, theme and the two reset actions. */
function ProfileMenu({ initial, label, dark, onTheme, onGo, onCommunity, onResetBankroll, onResetAll }: {
  initial: string; label: string; dark: boolean; onTheme: () => void; onGo: (page: string) => void; onCommunity: () => void; onResetBankroll: () => void; onResetAll: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) { return; }
    const close = (event: MouseEvent | KeyboardEvent) => {
      // oxlint-disable-next-line @nkzw/no-instanceof -- Distinguish keyboard and pointer events in the menu close handler.
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !ref.current?.contains(event.target as Node)) { setOpen(false); }
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", close);
    return () => { window.removeEventListener("mousedown", close); window.removeEventListener("keydown", close); };
  }, [open]);
  const item = "flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-xs text-[#c9d2cf] hover:bg-white/4 hover:text-white";
  const run = (action: () => void) => () => { setOpen(false); action(); };
  return <div ref={ref} className="relative ml-1">
    <button type="button" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} aria-label="Profile menu" className="flex h-8 w-8 items-center justify-center rounded-full bg-[#31402c] text-xs font-bold text-lime">{initial}</button>
    {open && <div role="menu" className="absolute right-0 top-10 z-50 w-60 overflow-hidden rounded-xl border border-line bg-[#11171b] py-1 shadow-2xl">
      {label && <button type="button" role="menuitem" onClick={run(onCommunity)} className="block w-full border-b border-line px-3 py-2.5 text-left"><span className="block truncate text-xs font-semibold text-white">{label}</span><span className="block text-[10px] text-muted">Anonymous profile in this browser</span></button>}
      <button type="button" role="menuitem" onClick={run(() => onGo("Settings"))} className={item}><Settings2 size={14} />Settings</button>
      <button type="button" role="menuitem" onClick={run(() => { onGo("Settings"); setTimeout(() => document.getElementById("preferences")?.scrollIntoView({ behavior: "smooth" }), 150); })} className={item}><SlidersHorizontal size={14} />Preferences</button>
      <button type="button" role="menuitem" onClick={run(onTheme)} className={item}>{dark ? <Sun size={14} /> : <Moon size={14} />}Theme: {dark ? "switch to light" : "switch to dark"}</button>
      <div className="my-1 border-t border-line" />
      <button type="button" role="menuitem" onClick={run(onResetBankroll)} className={item}><RotateCcw size={14} />Reset Bankroll</button>
      <button type="button" role="menuitem" onClick={run(onResetAll)} className={`${item} text-rose-300 hover:text-rose-200`}><Trash2 size={14} />Reset Application Data</button>
    </div>}
  </div>;
}

/**
 * Dashboard widget: each league's pick from Games of the Day. Uses preview mode, which never spends
 * Odds API credits: it shows the last computed picks (the full page loads anything missing).
 */
function GamesOfDayWidget({ onGo }: { onGo: (page: string) => void }) {
  const query = useQuery({ queryKey: ["games-of-the-day", "preview"], queryFn: () => api.gamesOfDay({ preview: true }), refetchInterval: 15 * 60_000, staleTime: 60_000 });
  const short: Record<string, string> = { nba: "NBA", nfl: "NFL", mlb: "MLB", nhl: "NHL", ncaab: "NCAA" };
  return <div className="mt-4 rounded-2xl border border-line bg-panel p-4 sm:p-5">
    <div className="mb-3 flex items-center justify-between"><div className="flex items-center gap-2"><Flame size={16} className="text-lime" /><p className="text-sm font-semibold">Games of the Day</p></div><button type="button" onClick={() => onGo("Games of the Day")} className="text-[11px] font-semibold text-lime">View all <span>→</span></button></div>
    {query.isLoading ? <p className="text-xs text-muted">Loading picks…</p> : <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">{(query.data?.leagues ?? []).map((league) => {
      const pick = league.gameOfDay?.recommended ?? league.bestBets.overall;
      return <button key={league.league} type="button" onClick={() => onGo("Games of the Day")} className="rounded-xl border border-line bg-[#0e1416] p-3 text-left hover:border-[#536048]">
        <p className="text-[10px] font-bold tracking-wider text-lime">{short[league.league]} PICK</p>
        {pick ? <><p className="mt-1 text-xs font-bold text-white">{pick.label} <span className="font-semibold text-muted">{pick.american > 0 ? `+${pick.american}` : pick.american}</span></p><p className="mt-0.5 truncate text-[10px] text-muted">{pick.game.label}</p><p className="mt-1 text-[10px] text-lime">{"★".repeat(pick.stars)}<span className="text-[#3a454a]">{"★".repeat(5 - pick.stars)}</span> <span className="text-muted">{pick.rating} · EV {(pick.ev * 100).toFixed(1)}%</span></p></>
          : <p className="mt-1 text-[11px] text-muted">{league.status === "no_games" ? "No games on the slate" : "No qualifying pick"}</p>}
      </button>;
    })}</div>}
  </div>;
}

/** Dashboard shortcuts to Odds, Stats and Injury report with live counts (these calls don't count as visits). */
function ResearchShortcuts({ onGo }: { onGo: (page: string) => void }) {
  const books = useQuery({ queryKey: ["odds-sportsbooks"], queryFn: api.oddsSportsbooks, staleTime: 60_000 });
  const injuries = useQuery({
    queryKey: ["key-injuries"],
    queryFn: async () => {
      const results = await Promise.allSettled(LEAGUES.map((league) => api.injuryImpact(league, 30, 60)));
      return results.reduce((total, result) => total + (result.status === "fulfilled" ? result.value.impacts.length : 0), 0);
    },
    staleTime: 5 * 60_000,
  });
  const priced = books.data?.sportsbooks.filter((book) => book.prices > 0).length;
  const cards = [
    { page: "Odds screen", title: "Odds", icon: <Compass size={17} />, value: books.data ? `${priced} sportsbook${priced === 1 ? "" : "s"} with live prices` : books.error ? "Odds unavailable right now" : "Checking sportsbooks…" },
    { page: "Stats", title: "Stats", icon: <Trophy size={17} />, value: "Leaders, players, teams and comparisons for NBA, NFL, MLB, NHL and NCAAB" },
    { page: "Injury report", title: "Injury report", icon: <HeartPulse size={17} />, value: injuries.data !== undefined ? `${injuries.data} key injur${injuries.data === 1 ? "y" : "ies"} across the leagues` : "Loading injuries…" },
  ];
  return <div className="mt-4 grid gap-3 md:grid-cols-3">{cards.map((card) => <button key={card.page} type="button" onClick={() => onGo(card.page)} className="flex items-start gap-3 rounded-2xl border border-line bg-panel p-4 text-left hover:border-[#536048]">
    <span className="rounded-lg bg-lime/10 p-2 text-lime">{card.icon}</span>
    <span className="min-w-0"><span className="block text-sm font-semibold text-white">{card.title} <span className="text-lime">→</span></span><span className="mt-1 block text-[11px] leading-relaxed text-muted">{card.value}</span><span className="mt-1 block text-[10px] font-semibold text-lime">+$25 research credit a day</span></span>
  </button>)}</div>;
}

function SettingsPage({ user, onUpdated, onResetBankroll, onResetAll }: { user: User | null; onUpdated: (user: User) => void; onResetBankroll: () => void; onResetAll: () => void }) {
  const [name, setName] = useState(user?.username ?? "");
  const [books, setBooks] = useState<Array<{ id: number; name: string; favorite: boolean }>>([]);
  const [message, setMessage] = useState("");
  // The profile can load after this page opens.
  useEffect(() => { if (user) { setName((current) => current || user.username); } }, [user]);
  useEffect(() => { api.sportsbooks().then((data) => setBooks(data.sportsbooks)).catch((error: unknown) => setMessage(error instanceof Error ? error.message : "Could not load sportsbooks")); }, []);
  async function saveName() {
    try { const result = await api.saveProfile(name); onUpdated(result.user); setMessage("Display name saved."); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not save the display name"); }
  }
  async function toggle(book: typeof books[number]) {
    try { const result = await api.favorite(book.id, !book.favorite); setBooks(books.map((item) => item.id === book.id ? { ...item, favorite: result.favorite } : item)); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not update favorite"); }
  }
  return <section><PageHeading eyebrow="PREFERENCES" title="Settings" subtitle="Your display name, favorite sportsbooks, community profile and data." />
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-2xl border border-line bg-panel p-5"><h3 className="text-sm font-semibold">Display name</h3><p className="mt-1 text-xs text-muted">Shown on your bets and picks. There&apos;s no account or password.</p><label className="mt-5 block text-xs text-muted">Name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className="mt-2 w-full rounded-lg border border-line bg-[#0c1114] px-3 py-2.5 text-sm text-white outline-hidden focus:border-lime" /></label><button type="button" onClick={() => void saveName()} disabled={name.trim().length < 2} className="mt-5 rounded-lg bg-lime px-4 py-2 text-xs font-bold text-[#11170c] disabled:opacity-50">Save name</button>{message && <p className="mt-3 text-xs text-muted">{message}</p>}</div>
      <div className="rounded-2xl border border-line bg-panel p-5"><h3 className="text-sm font-semibold">Favorite sportsbooks</h3><p className="mt-1 text-xs text-muted">Choose books to prioritize in your research.</p><div className="mt-4 space-y-2">{books.length ? books.map((book) => <button key={book.id} type="button" onClick={() => void toggle(book)} aria-pressed={book.favorite} className="flex w-full items-center justify-between rounded-lg border border-line bg-[#0c1114] px-3 py-2.5 text-xs"><span>{book.name}</span><Bookmark size={15} className={book.favorite ? "fill-lime text-lime" : "text-muted"} /></button>) : <p className="text-xs text-muted">Loading sportsbooks…</p>}</div></div>
    </div>
    <div id="preferences" className="scroll-mt-24"><SocialSettings /></div>
    <div className="mt-4 rounded-2xl border border-line bg-panel p-5"><h3 className="text-sm font-semibold">Your data</h3><p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">SharpStats has no accounts. This browser keeps a private ID that links it to your anonymous profile: Research Bankroll, bets, research log, favorites and preferences. Clearing site data or using another browser starts a new profile.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-line bg-[#0e1416] p-4"><p className="text-xs font-semibold text-white">Reset Bankroll</p><p className="mt-1 text-[11px] leading-relaxed text-muted">Back to $500. Deletes your bets (open ones too), bankroll history and research credits. Research level, streak, badges, favorites and preferences stay.</p><button type="button" onClick={onResetBankroll} className="mt-3 flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs hover:border-[#536048]"><RotateCcw size={13} />Reset Bankroll</button></div>
        <div className="rounded-xl border border-rose-900/50 bg-rose-950/10 p-4"><p className="text-xs font-semibold text-white">Reset Application Data</p><p className="mt-1 text-[11px] leading-relaxed text-muted">Deletes everything for this browser, including your community profile and picks, and starts a new $500 profile.</p><button type="button" onClick={onResetAll} className="mt-3 flex items-center gap-2 rounded-lg border border-rose-900/60 px-3 py-2 text-xs text-rose-300 hover:bg-rose-950/30"><Trash2 size={13} />Reset Application Data</button></div>
      </div>
    </div>
  </section>;
}

export default App;
