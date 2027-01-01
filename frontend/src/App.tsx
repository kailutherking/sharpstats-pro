import { useRefreshInterval, useSetUpdatesPaused, useUpdatesPaused } from "./lib/autoRefresh";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
import { Modal, ModalCloseButton } from "./components/Modal";
import { ConfirmAction } from "./components/ConfirmAction";
import { QueryError } from "./components/QueryError";
import "./shell.css";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryStatus } from "@tanstack/react-query";
import {
  Activity, ArrowDownRight, ArrowUpRight, BarChart3, Calculator, CircleHelp, CircleUser,
  Coins, Compass, FileSpreadsheet, Flame, Gauge, HeartPulse, Menu, Moon, Plus, Radio, RotateCcw, Search, Settings2, SlidersHorizontal,
  ShieldAlert, Sun, Target, Trash2, Trophy, Wallet, X,
} from "lucide-react";
import { api } from "./lib/api";
import { clearLocalData, deviceIsEphemeral } from "./lib/device";
import type { Bet, Performance, Summary } from "./lib/types";
import type { League } from "./lib/statsTypes";
import { CurveChart, PerformanceChart } from "./components/Charts";
import { StatCard } from "./components/StatCard";
import { MarketLab } from "./components/MarketLab";
import { communityTarget, normalizePath, pageFromLocation, pageFromPath, pages, resolvePage, routes } from "./lib/appRoutes";
import type { Page } from "./lib/appRoutes";
import { useNavStore } from "./lib/navStore";
import { useBetSlip } from "./lib/betSlipStore";
import type { NotificationLink, PostView } from "./lib/socialTypes";
import { NotificationCenter } from "./components/social/NotificationCenter";
import { ActivityFeed } from "./components/social/ActivityFeed";
import { BetSlip } from "./components/sim/BetSlip";
import { SimAnalytics } from "./components/sim/SimAnalytics";
import { ResearchLevelCard, ResearchLog, ResearchObjectives, RewardToasts, SessionSummary, StreakCard, useRewards } from "./components/economy/Economy";
import { BetTable, MakeABetPage } from "./pages/MakeABetPage";
import { ResearchPage } from "./pages/ResearchPage";
import { SettingsPage } from "./pages/SettingsPage";
import { BankrollPage } from "./pages/BankrollPage";
import { AccountPage } from "./pages/AccountPage";
import { useAccount } from "./lib/useAccount";
import { MetricTile, PageHeading } from "./components/WorkspacePage";
import { currency } from "./lib/currency";
import { errorText } from "./lib/marketFormat";

const StatsPage = lazy(() => import("./pages/StatsPage").then((module) => ({ default: module.StatsPage })));
const OddsPage = lazy(() => import("./pages/OddsPage").then((module) => ({ default: module.OddsPage })));
const CommunityPage = lazy(() => import("./pages/CommunityPage").then((module) => ({ default: module.CommunityPage })));
const InjuryReportPage = lazy(() => import("./pages/InjuryReportPage").then((module) => ({ default: module.InjuryReportPage })));
const GamesOfDayPage = lazy(() => import("./pages/GamesOfDayPage").then((module) => ({ default: module.GamesOfDayPage })));
const LiveGamesScreen = lazy(() => import("./pages/LiveGamesPage").then((module) => ({ default: module.LiveGamesScreen })));

const FollowingPage = lazy(() => import("./pages/PicksPages").then((module) => ({ default: module.FollowingPage })));
const FreePicksPage = lazy(() => import("./pages/PicksPages").then((module) => ({ default: module.FreePicksPage })));
const PremiumPicksPage = lazy(() => import("./pages/PicksPages").then((module) => ({ default: module.PremiumPicksPage })));
const CreatorsPage = lazy(() => import("./pages/CreatorsPage").then((module) => ({ default: module.CreatorsPage })));
const CreatorStudioPage = lazy(() => import("./pages/CreatorStudioPage").then((module) => ({ default: module.CreatorStudioPage })));
const SubscriptionsPage = lazy(() => import("./pages/SubscriptionsPage").then((module) => ({ default: module.SubscriptionsPage })));
const AdminPage = lazy(() => import("./pages/AdminPage").then((module) => ({ default: module.AdminPage })));

const LEAGUES: Array<League> = ["nba", "nfl", "mlb", "nhl", "ncaab"];
const percent = (value: number) => `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`;
const THEME_KEY = "sharpstats:theme";
/** Reads the saved theme; storage can be unavailable (private windows), so fall back to dark. */
function savedDark() {
  try { return localStorage.getItem(THEME_KEY) !== "light"; } catch { return true; }
}
function greeting(hour = new Date().getHours()) {
  return hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

function Brand() {
  return <div className="flex items-center gap-2.5"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-solid text-on-accent"><Activity size={20} strokeWidth={2.8} /></div><p className="font-display text-[15px] font-extrabold tracking-tight text-foreground">sharpstats<span className="text-accent">.</span></p></div>;
}

function App() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(() => pageFromLocation(window.location));
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [dark, setDark] = useState(savedDark);
  const [helpOpen, setHelpOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const routeRef = useRef<HTMLDivElement>(null);
  const [reset, setReset] = useState<"bankroll" | "all" | null>(null);
  const [resetError, setResetError] = useState("");
  const focusRoute = useCallback(() => {
    requestAnimationFrame(() => {
      routeRef.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    });
  }, []);
  const open = useCallback((target: string) => {
    const nextPage = resolvePage(target);
    if (!nextPage) { return; }
    setPage(nextPage);
    setMenuOpen(false);
    focusRoute();
  }, [focusRoute]);
  const go = useNavStore((state) => state.go);
  const follow = (event: ReactMouseEvent<HTMLAnchorElement>, target: Page) => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) { return; }
    event.preventDefault();
    if (target === "Community") { go("Community", { community: { tab: "feed" } }); } else { open(target); }
  };
  const navPage = useNavStore((state) => state.page);
  const consumePage = useNavStore((state) => state.consumePage);
  const addToSlip = useBetSlip((state) => state.add);
  const summaryQuery = useQuery({ queryKey: ["summary"], queryFn: api.summary });
  const performanceQuery = useQuery({ queryKey: ["performance"], queryFn: api.performance });
  const betFilter = page === "Make A Bet" ? search : "";
  const betsQuery = useQuery({ queryKey: ["bets", betFilter], queryFn: () => api.bets(betFilter), enabled: page === "Overview" || page === "Make A Bet" });
  const rewards = useRewards();
  const account = useAccount();
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: api.profile, staleTime: 5 * 60_000 });
  const meQuery = useQuery({ queryKey: ["social-me"], queryFn: api.socialMe, staleTime: 60_000 });
  const displayName = profileQuery.data?.user.username ?? "";
  const summary = summaryQuery.data ?? null;
  const performance = performanceQuery.data ?? null;
  const bets = useMemo(() => betsQuery.data?.bets ?? [], [betsQuery.data]);
  const relevantError = (page === "Overview" || page === "Bankroll" || page === "Analytics") && summaryQuery.isError
    || (page === "Overview" || page === "Bankroll") && rewards.isError;
  const refresh = useCallback(async () => {
    await Promise.all(["summary", "performance", "bets", "rewards"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
  }, [queryClient]);

  useEffect(() => {
    const path = routes[page].path;
    const current = normalizePath(window.location.pathname);
    document.title = page === "Overview" ? "SharpStats Pro" : `${page} · SharpStats Pro`;
    if ((current === path || (page === "Community" && communityTarget(current))) && !window.location.hash) { return; }
    // "/", unknown paths and old hash links are rewritten in place; real navigation adds a history entry.
    const known = (pageFromPath(current) ?? communityTarget(current)) && !window.location.hash;
    if (known) { window.history.pushState(null, "", path); }
    else { window.history.replaceState(null, "", path); }
  }, [page]);
  useEffect(() => {
    const onPop = () => open(pageFromLocation(window.location));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [open]);
  useEffect(() => {
    const themeColor = getComputedStyle(document.documentElement).getPropertyValue("--color-canvas").trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", themeColor);
    try { localStorage.setItem(THEME_KEY, dark ? "dark" : "light"); } catch { /* storage unavailable */ }
  }, [dark]);
  useEffect(() => {
    // ⌘K / Ctrl+K focuses bet search, as the header hint promises.
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        if (document.querySelector("dialog[open]")) { return; }
        event.preventDefault();
        if (searchRef.current?.offsetParent) { searchRef.current.focus(); }
        else {
          setPage("Make A Bet");
          requestAnimationFrame(() => document.getElementById("bet-history-search")?.focus());
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (!navPage) { return; }
    open(navPage);
    consumePage();
  }, [navPage, consumePage, open]);
  useEffect(() => {
    if (!menuOpen) { return; }
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = () => { if (desktop.matches) { setMenuOpen(false); } };
    desktop.addEventListener("change", closeOnDesktop);
    closeOnDesktop();
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [menuOpen]);

  /** Routes notification and feed links to the right page (and game, profile or post). */
  const navigate = useCallback((link: NotificationLink) => {
    const target = resolvePage(link.page ?? "Overview");
    if (target === "Community") { go("Community", { community: { handle: link.handle, postId: link.postId } }); }
    else if ((target === "Stats" || target === "Live games") && link.league && link.gameId) { go("Live games", { live: { league: link.league as League, gameId: link.gameId } }); }
    else { go(target ?? link.page ?? "Overview"); }
  }, [go]);
  /** Tailing copies a shared simulated pick onto your bet slip; the server re-prices it before you confirm. */
  const tail = useCallback((post: PostView) => {
    const leg = post.pick?.tail;
    if (!leg) { window.alert("Only open single picks placed through the bet slip can be tailed before their game starts."); return; }
    addToSlip({ key: leg.selectionId, kind: "market", sport: leg.sport as Parameters<typeof addToSlip>[0]["sport"], gameId: leg.gameId, selectionId: leg.selectionId, book: leg.book, american: leg.american, label: leg.label, event: leg.event, bookName: leg.bookName });
  }, [addToSlip]);
  const clearSlip = useBetSlip((state) => state.clear);
  async function performReset() {
    setResetError("");
    try {
      if (reset === "all") {
        await api.deleteProfile();
        clearLocalData();
        queryClient.clear();
        window.location.replace(routes.Overview.path);
      } else if (reset === "bankroll") {
        await api.resetBankroll();
        clearSlip();
        await queryClient.invalidateQueries();
        open("Overview");
      }
      setReset(null);
    } catch (error) {
      setResetError(reset === "all" ? errorText(error, "SharpStats data couldn’t be reset. Try again.") : "The bankroll couldn’t be reset. Try again.");
    }
  }
  const promptReset = (target: "bankroll" | "all") => {
    setResetError("");
    setReset(target);
  };
  const section = routes[page].section;
  const balance = rewards.data?.bankroll ?? null;
  const growth = balance && balance.startingBankroll ? (balance.currentBankroll / balance.startingBankroll - 1) * 100 : 0;
  const lazyFallback = <p role="status" className="grid min-h-[240px] place-items-center text-sm text-muted">Loading {page}…</p>;

  const visiblePages = pages.filter((name) => (name !== "Admin" || account.data?.isAdmin) && (name !== "Subscriptions" || account.data?.features.premium));
  const openProfile = (handle: string) => go("Community", { community: { handle } });

  function sidebar(mobile: boolean) {
    return <>
      <div className="flex items-center justify-between px-1"><Brand />{mobile && <ModalCloseButton onClose={() => setMenuOpen(false)} label="Close navigation" />}</div>
      <button type="button" onClick={() => open("Bankroll")} className="mt-8 rounded-xl border border-line bg-surface-inset p-3 text-left"><div className="flex items-center justify-between"><div><p className="text-[10px] text-muted">RESEARCH BANKROLL</p><p className="mt-1.5 font-display text-xl font-bold tabular-nums">{balance ? currency(balance.currentBankroll) : "—"}</p></div><div className="rounded-lg bg-accent-subtle p-2 text-accent"><Wallet size={17} /></div></div><p className="mt-3 text-[10px] text-muted">{balance ? `${currency(balance.available)} available` : rewards.isError ? "Bankroll unavailable" : "Loading…"}</p></button>
      <nav aria-label="Main navigation" className="sidebar-navigation mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1">{visiblePages.map((name, index) => {
        const { icon: Icon, path, section } = routes[name];
        const previousSection = index > 0 ? routes[visiblePages[index - 1]].section : undefined;
        const active = page === name;
        return <div key={name}>
          {section !== previousSection && <p className="mb-2 mt-7 px-3 text-[9px] font-bold tracking-[0.18em] text-muted">{section}</p>}
          <a href={path} onClick={(event) => follow(event, name)} aria-current={active ? "page" : undefined}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] ${active ? "bg-accent-selected font-semibold text-accent" : "text-secondary hover:bg-surface-hover hover:text-foreground"}`}>
            <Icon aria-hidden="true" size={17} strokeWidth={active ? 2 : 1.5} absoluteStrokeWidth />{name}
          </a>
        </div>;
      })}</nav>
      <button type="button" onClick={() => open("Research")} className="mt-4 rounded-xl border border-accent-border bg-accent-subtle p-3.5 text-left"><div className="flex items-center gap-2 text-accent"><Coins size={15} /><span className="text-xs font-semibold">Today&apos;s research</span></div><p className="mt-2 text-[11px] leading-relaxed text-secondary">{rewards.data ? `${rewards.data.session.done}/${rewards.data.session.total} objectives · ${rewards.data.streak.current}-day streak · +${currency(rewards.data.earnedToday)} credits` : "Complete research objectives to earn credits."}</p></button>
    </>;
  }

  return <div className={`${dark ? "" : "light-mode "}app-shell min-h-screen bg-canvas text-foreground`}>
    <a className="skip-link" href="#main-content" onClick={(event) => { event.preventDefault(); routeRef.current?.focus({ preventScroll: true }); routeRef.current?.scrollIntoView(); }}>Skip to content</a>
    <aside className="fixed inset-y-0 start-0 z-40 hidden w-[248px] flex-col border-e border-line bg-surface-raised px-4 py-5 lg:flex">
      {sidebar(false)}
    </aside>
    {menuOpen && <Modal aria-label="Navigation" onClose={() => setMenuOpen(false)} className="modal-drawer sidebar-drawer w-[248px] border-e border-line bg-surface-raised text-foreground">
      <div className="sidebar-content flex h-full min-h-0 flex-col px-4 py-5">{sidebar(true)}</div>
    </Modal>}
    <main className="min-h-screen min-w-0 lg:ms-[248px]">
      <header className="app-header sticky top-0 z-20 flex items-center justify-between gap-1 border-b border-line bg-canvas px-4 sm:px-7 lg:px-9">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3"><button type="button" onClick={() => setMenuOpen(true)} className="grid size-9 shrink-0 place-items-center rounded-md text-muted lg:hidden" aria-haspopup="dialog" aria-label="Open navigation"><Menu size={20} /></button><span aria-hidden="true" className="hidden shrink-0 text-xs text-muted sm:inline">{section.charAt(0) + section.slice(1).toLowerCase()} /</span><h1 className="sr-only">{page}</h1><span aria-hidden="true" className="font-display text-sm leading-tight font-bold text-foreground sm:text-xs">{page}</span></div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <div className="relative hidden w-52 md:block"><Search className="absolute start-3 top-2.5 text-muted" size={15} /><input ref={searchRef} value={search} onChange={(e) => { setSearch(e.target.value); if (e.target.value && page !== "Make A Bet") { setPage("Make A Bet"); } }} placeholder="Search your bets" aria-label="Search your bets" className="w-full rounded-lg border border-line bg-panel py-2 ps-9 pe-12 text-xs outline-hidden focus:border-accent-border" /><kbd className="absolute end-2 top-2 rounded-sm border border-line px-1 text-[9px] text-muted">⌘ K</kbd></div>
          <button type="button" onClick={() => setDark(!dark)} className="rounded-lg p-2 text-muted hover:bg-surface-hover hover:text-foreground" aria-label="Light theme" aria-pressed={!dark}>{dark ? <Sun size={17} /> : <Moon size={17} />}</button>
          <NotificationCenter onNavigate={navigate} />
          <ProfileMenu signedIn={account.data?.signedIn ?? false} initial={(displayName || "S").slice(0, 1).toUpperCase()} label={meQuery.data ? `@${meQuery.data.handle}` : displayName} dark={dark} onTheme={() => setDark(!dark)} onGo={open} onCommunity={() => go("Community", { community: { tab: "profile" } })} onResetBankroll={() => promptReset("bankroll")} onResetAll={() => promptReset("all")} />
        </div>
      </header>
      {deviceIsEphemeral && <div className="mx-4 mt-4 rounded-xl border border-warning-border bg-warning-subtle px-4 py-3 text-xs text-warning sm:mx-8">This browser isn&apos;t saving site data (private window or blocked storage), so your bankroll and bets last only until you close this tab.</div>}
      {relevantError && <div className="mx-4 mt-4 sm:mx-8"><QueryError message="Some workspace data couldn’t be loaded." onRetry={() => void refresh()} /></div>}
      <div id="main-content" ref={routeRef} data-route-focus tabIndex={-1} role="region" aria-label={page} className="route-content mx-auto max-w-[1500px] px-4 pt-6 sm:px-7 sm:pt-8 lg:px-9 lg:pb-8">
        {page === "Overview" && <Overview name={displayName} summary={summary} bets={bets} betsStatus={betsQuery.status} onRetryBets={() => void betsQuery.refetch()} rewards={rewards.data} rewardsFailed={rewards.isError} growth={growth} onGo={open} onTail={tail} onProfile={(handle) => go("Community", { community: { handle } })} onProfileBadges={() => go("Community", { community: { tab: "profile" } })} />}
        {page === "Make A Bet" && <MakeABetPage bets={bets} profilePublic={meQuery.data?.isPublic} checkingProfile={meQuery.isFetching} onRetryProfile={() => void meQuery.refetch()} betsStatus={betsQuery.status} onRetryBets={() => void betsQuery.refetch()} search={search} setSearch={setSearch} />}
        {page === "Analytics" && <Analytics performance={performance} summary={summary} loading={summaryQuery.isPending} performanceLoading={performanceQuery.isPending} onRetryPerformance={() => void performanceQuery.refetch()} onGo={open} />}
        {page === "Community" && <Suspense fallback={lazyFallback}><CommunityPage myHandle={meQuery.data?.handle ?? null} onTail={tail} /></Suspense>}
        {page === "Following" && <Suspense fallback={lazyFallback}><FollowingPage onProfile={openProfile} onTail={tail} onGo={open} /></Suspense>}
        {page === "Free Picks" && <Suspense fallback={lazyFallback}><FreePicksPage onProfile={openProfile} onTail={tail} onGo={open} /></Suspense>}
        {page === "Premium Picks" && <Suspense fallback={lazyFallback}><PremiumPicksPage onProfile={openProfile} onTail={tail} onGo={open} /></Suspense>}
        {page === "Discover Creators" && <Suspense fallback={lazyFallback}><CreatorsPage onProfile={openProfile} /></Suspense>}
        {page === "Creator Studio" && <Suspense fallback={lazyFallback}><CreatorStudioPage onProfile={openProfile} onGo={open} /></Suspense>}
        {page === "Subscriptions" && <Suspense fallback={lazyFallback}><SubscriptionsPage onProfile={openProfile} onGo={open} /></Suspense>}
        {page === "Account" && <AccountPage />}
        {page === "Admin" && <Suspense fallback={lazyFallback}><AdminPage onProfile={openProfile} /></Suspense>}
        {page === "Research" && <ResearchPage onGo={open} />}
        {page === "Odds screen" && <Suspense fallback={lazyFallback}><OddsPage /></Suspense>}
        {page === "Stats" && <Suspense fallback={lazyFallback}><StatsPage /></Suspense>}
        {page === "Injury report" && <Suspense fallback={lazyFallback}><InjuryReportPage /></Suspense>}
        {page === "Games of the Day" && <Suspense fallback={lazyFallback}><GamesOfDayPage /></Suspense>}
        {page === "Live games" && <Suspense fallback={lazyFallback}><LiveGamesScreen /></Suspense>}
        {page === "Market lab" && <MarketLab />}
        {page === "Parlay builder" && <ParlayBuilder onSlip={() => open("Make A Bet")} />}
        {page === "Pick analysis" && <PickAnalysis bankroll={balance?.available} bankrollFailed={rewards.isError} onRetryBankroll={() => void rewards.refetch()} />}
        {page === "Bankroll" && <BankrollPage summary={summary} refresh={refresh} />}
        {page === "Settings" && <SettingsPage user={profileQuery.data?.user ?? null} onResetBankroll={() => promptReset("bankroll")} onResetAll={() => promptReset("all")} />}
        <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-line py-5 text-[10px] text-muted sm:pe-32"><span>© {new Date().getFullYear()} SharpStats Pro · Sports research and betting intelligence. The Research Bankroll is a virtual balance for tracking decisions: no real money, no withdrawals. Picks are opinions, not guarantees. SharpStats isn&apos;t a sportsbook and takes no bets. 21+. Gambling problem? Call 1-800-GAMBLER.</span><span className="flex min-w-0 flex-wrap items-center gap-3 text-xs"><button type="button" onClick={() => setHelpOpen(true)} className="hover:text-foreground"><CircleHelp size={13} className="inline" /> Help center</button><button type="button" onClick={() => open("Settings")} className="hover:text-foreground">Preferences</button></span></footer>
      </div>
    </main>
    <nav aria-label="Quick navigation" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-[repeat(4,minmax(0,1fr))_minmax(4.5rem,1.1fr)] border-t border-line bg-surface-raised/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
      {([["Overview", "Home"], ["Make A Bet", "Bet"], ["Live games", "Live"], ["Research", "Research"], ["Community", "Community"]] as const).map(([name, label]) => {
        const { icon: Icon, path } = routes[name];
        return <a key={name} href={path} onClick={(event) => follow(event, name)} aria-current={page === name ? "page" : undefined} className={`grid min-h-[56px] min-w-0 content-start justify-items-center gap-1 px-0.5 pt-2 text-center text-[10px] wrap-anywhere ${page === name ? "font-semibold text-accent" : "text-muted"}`}><Icon aria-hidden="true" size={19} strokeWidth={page === name ? 2 : 1.5} absoluteStrokeWidth />{label}</a>;
      })}
    </nav>
    <BetSlip />
    <RewardToasts />
    {helpOpen && <HelpCenter onClose={() => setHelpOpen(false)} onGo={(target) => { setHelpOpen(false); open(target); }} />}
    {reset && <ConfirmAction title={reset === "all" ? "Reset all SharpStats data?" : "Reset your bankroll to $500?"} confirmLabel={reset === "all" ? "Reset all data" : "Reset bankroll"} onClose={() => setReset(null)} onConfirm={performReset}>
      <p>{reset === "all" ? "This permanently deletes your profile (and your account, if you’re signed in), including your bets, research, preferences, and community picks. A new profile starts with $500." : "This permanently deletes your bets, bankroll history, and research credits. You keep your research level, streak, badges, favorites, and preferences. Shared picks stay published and lose their link to the original bets."}</p>
      {resetError && <p role="alert" className="mt-2 text-danger">{resetError}</p>}
    </ConfirmAction>}
  </div>;
}

/** Live and scheduled games across every league today (from the live game feeds). */
function useGamesToday() {
  return useQuery({
    queryKey: ["games-today"],
    queryFn: async () => {
      const results = await Promise.allSettled(LEAGUES.map((league) => api.liveGames(league)));
      const counts = results.reduce((total, result) => result.status === "fulfilled"
        ? { live: total.live + result.value.counts.live, upcoming: total.upcoming + result.value.counts.pregame, reported: total.reported + 1 }
        : total, { live: 0, upcoming: 0, reported: 0 });
      if (!counts.reported) { throw new Error("Game schedules are unavailable"); }
      return counts;
    },
    staleTime: 60_000,
    refetchInterval: useRefreshInterval(120_000),
  });
}

function Overview({ name, summary, bets, betsStatus, onRetryBets, rewards, rewardsFailed, growth, onGo, onTail, onProfile, onProfileBadges }: {
  name: string; summary: Summary | null; bets: Array<Bet>; betsStatus: QueryStatus; onRetryBets: () => void;
  rewards: ReturnType<typeof useRewards>["data"]; rewardsFailed: boolean; growth: number;
  onGo: (page: string) => void; onTail: (post: PostView) => void; onProfile: (handle: string) => void; onProfileBadges: () => void;
}) {
  const games = useGamesToday();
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
  const gameNote = !games.data ? (games.isError ? "Game schedules unavailable" : "Checking today’s schedule…")
    : games.data.reported < LEAGUES.length ? `${games.data.live} live · ${games.data.upcoming} upcoming · some leagues unavailable`
      : games.data.live || games.data.upcoming ? `${games.data.live} live · ${games.data.upcoming} upcoming` : "No live or upcoming games";
  const rewardsNote = rewardsFailed ? "Research Bankroll unavailable" : "Loading…";
  return <section>
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div className="min-w-0 wrap-anywhere"><h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-[30px]">{greeting()}{name ? `, ${name.split(" ")[0]}` : ""}</h2><p className="mt-1.5 text-sm text-muted">Work through today&apos;s research objectives, then test your reads with your Research Bankroll.</p></div><button type="button" onClick={() => onGo("Make A Bet")} className="flex items-center gap-2 rounded-xl bg-accent-solid px-4 py-2.5 text-xs font-bold text-on-accent hover:bg-accent-hover"><Plus size={16} absoluteStrokeWidth strokeWidth={2.5} />Find a bet</button></div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      <StatCard title="Current bankroll" value={balance ? currency(balance.currentBankroll) : "—"} note={balance ? `${currency(balance.available)} available · ${percent(growth)} since start` : rewardsNote} icon={<Wallet size={18} />} positive={growth >= 0} />
      <StatCard title="Open bets" value={balance ? String(balance.pendingBets) : "—"} note={balance ? (balance.pendingBets ? `${currency(balance.exposure)} at risk · potential payout ${currency(balance.potentialPayout)}` : "No open bets") : rewardsNote} icon={<FileSpreadsheet size={18} />} />
      <StatCard title="Research credits today" value={rewards ? `+${currency(rewards.earnedToday)}` : "—"} note={rewards ? `${rewards.session.actionsToday} research action${rewards.session.actionsToday === 1 ? "" : "s"} · P/L today ${currency(summary?.daily_pl ?? 0)}` : rewardsNote} icon={<Coins size={18} />} positive />
      <StatCard title="Live games available" value={games.data ? String(games.data.live + games.data.upcoming) : "—"} note={gameNote} icon={<Radio size={18} />} />
    </div>
    <ResearchShortcuts onGo={onGo} />
    <GamesOfDayWidget onGo={onGo} />
    <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(280px,1fr)]">
      <div className="rounded-2xl border border-line bg-panel p-4 sm:p-5"><div className="mb-4 flex items-center justify-between"><div><div className="flex items-center gap-2"><Target size={16} className="text-accent" /><p className="text-sm font-semibold">Daily research objectives</p></div><p className="mt-1 text-[11px] text-muted">A pre-game research workflow. Each step earns research credits and XP.</p></div><button type="button" onClick={() => onGo("Research")} className="text-[11px] font-semibold text-accent">Research hub <span aria-hidden="true" className="inline-block rtl:-scale-x-100">→</span></button></div>{rewardsFailed && !rewards ? <p className="text-sm text-muted">Research objectives unavailable.</p> : <ResearchObjectives rewards={rewards} onGo={onGo} />}</div>
      <div className="space-y-3 rounded-2xl border border-line bg-panel p-4 sm:p-5">
        <div><p className="text-sm font-semibold">Your research progress</p><p className="mt-1 text-[11px] text-muted">{rewards ? `${rewards.researchActions.toLocaleString()} research actions logged · ${currency(rewards.lifetimeEarned)} in research credits` : rewardsNote}</p></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">{(!rewardsFailed || rewards) && <><ResearchLevelCard rewards={rewards} onProfile={onProfileBadges} /><StreakCard rewards={rewards} /></>}</div>
        {rewards && <SessionSummary rewards={rewards} />}
        {rewards && <div className="overflow-hidden rounded-xl border border-line"><p className="border-b border-line px-5 py-2.5 text-[10px] font-bold uppercase tracking-wider text-muted">Research log</p><ResearchLog rewards={rewards} limit={4} /></div>}
      </div>
    </div>
    <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(280px,1fr)]">
      <div className="rounded-2xl border border-line bg-panel p-4 sm:p-5"><p className="text-sm font-semibold">Bankroll growth</p><p className="mb-4 mt-1 text-[11px] text-muted">Available balance after every research credit, stake and payout</p>{ledger.isPending ? <p role="status" className="text-sm text-muted">Loading bankroll history…</p> : ledger.isError && !ledger.data ? <QueryError message="Couldn’t load bankroll history." onRetry={() => void ledger.refetch()} /> : <CurveChart id="overviewBankroll" name="Available" points={curve} empty="Your bankroll chart starts with your first research credit or bet." />}</div>
      <div className="rounded-2xl border border-line bg-panel p-4 sm:p-5"><div className="flex items-center justify-between"><div><p className="text-sm font-semibold">Performance</p><p className="mt-1 text-[11px] text-muted">From your graded bets</p></div><BarChart3 size={16} className="text-accent" /></div>
        {hasHistory && summary ? <div className="mt-5 grid grid-cols-2 gap-3">
          <MiniStat label="ROI" value={percent(summary.roi)} tone={summary.roi >= 0 ? "text-accent" : "text-danger"} />
          <MiniStat label="Win rate" value={`${summary.win_rate.toFixed(1)}%`} note={`${summary.wins}-${Number(summary.decisions) - Number(summary.wins)}`} />
          <MiniStat label="Units" value={`${Number(summary.total_pl) / unit >= 0 ? "+" : ""}${(Number(summary.total_pl) / unit).toFixed(1)}u`} tone={Number(summary.total_pl) >= 0 ? "text-accent" : "text-danger"} note={`${currency(unit)} unit`} />
          <MiniStat label="Net profit" value={currency(summary.total_pl)} tone={Number(summary.total_pl) >= 0 ? "text-accent" : "text-danger"} />
        </div> : summary ? <EmptyPanel title="No betting history yet" body="Your ROI, win rate and units appear once your first bet is graded." action="Find a bet" onAction={() => onGo("Make A Bet")} /> : <p className="mt-4 text-sm text-muted">Performance metrics appear here once available.</p>}
        {hasHistory && <button type="button" onClick={() => onGo("Analytics")} className="mt-4 w-full rounded-lg border border-line py-2.5 text-xs font-semibold text-accent hover:bg-surface-hover">Explore analytics</button>}
      </div>
    </div>
    <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(280px,1fr)]">
      <div className="overflow-hidden rounded-2xl border border-line bg-panel"><div className="flex items-center justify-between border-b border-line px-4 py-4 sm:px-5"><div><p className="text-sm font-semibold">Recent bets</p><p className="mt-1 text-[11px] text-muted">Your latest bets</p></div><button type="button" onClick={() => onGo("Make A Bet")} className="text-[11px] font-semibold text-accent">Make A Bet <span aria-hidden="true" className="inline-block rtl:-scale-x-100">→</span></button></div>{betsStatus === "error" && !bets.length ? <div className="p-4"><QueryError message="Couldn’t load recent bets." onRetry={onRetryBets} /></div> : <BetTable bets={bets.slice(0, 5)} empty={betsStatus === "pending" ? "Loading recent bets…" : "No bets placed yet. Find a price on Make A Bet."} />}</div>
      <div className="rounded-2xl border border-line bg-panel p-4 sm:p-5"><div className="mb-4 flex items-center justify-between"><div><p className="text-sm font-semibold">Activity</p><p className="mt-1 text-[11px] text-muted">Picks, injury news and line moves</p></div><button type="button" onClick={() => onGo("Community")} className="text-[11px] font-semibold text-accent">Open feed <span aria-hidden="true" className="inline-block rtl:-scale-x-100">→</span></button></div><ActivityFeed compact onProfile={onProfile} onTail={onTail} onMore={() => onGo("Community")} /></div>
    </div>
  </section>;
}

function MiniStat({ label, value, note, tone = "text-foreground" }: { label: string; value: string; note?: string; tone?: string }) {
  return <div className="rounded-xl border border-line bg-surface-inset p-3"><p className="text-[9px] uppercase tracking-wider text-muted">{label}</p><p className={`mt-1 font-display text-lg font-bold tabular-nums ${tone}`}>{value}</p>{note && <p className="text-[10px] text-muted">{note}</p>}</div>;
}
function EmptyPanel({ title, body, action, onAction }: { title: string; body: string; action?: string; onAction?: () => void }) {
  return <div className="mt-5 rounded-xl border border-dashed border-line p-5 text-center"><p className="text-sm font-semibold text-foreground">{title}</p><p className="mx-auto mt-1 max-w-xs text-[11px] leading-relaxed text-muted">{body}</p>{action && onAction && <button type="button" onClick={onAction} className="mt-3 rounded-lg bg-accent-solid px-3 py-2 text-[11px] font-bold text-on-accent">{action}</button>}</div>;
}

function bestResult(group: Summary["best_sport"]) {
  return group ? `${group.name} · ${currency(group.profit_loss)}` : "—";
}

function Analytics({ performance, summary, loading, performanceLoading, onRetryPerformance, onGo }: { performance: Performance | null; summary: Summary | null; loading: boolean; performanceLoading: boolean; onRetryPerformance: () => void; onGo: (page: string) => void }) {
  if (!summary) {
    return <section><PageHeading eyebrow="PERFORMANCE" title="Analytics" subtitle="Every number comes from your graded bets." />
      {loading && <p role="status" className="text-sm text-muted">Loading analytics…</p>}
    </section>;
  }
  const hasHistory = summary.settled_bets > 0;
  const unit = Number(summary.bankroll.unit_size ?? 10) || 10;
  const groups = [{ title: "By sport", data: performance?.bySport ?? [] }, { title: "By sportsbook", data: performance?.byBook ?? [] }, { title: "By bet type", data: performance?.byType ?? [] }, { title: "By league", data: performance?.byLeague ?? [] }];
  if (!hasHistory) { return <section><PageHeading eyebrow="PERFORMANCE" title="Analytics" subtitle="Find the patterns behind your results." />
    <div className="rounded-2xl border border-line bg-panel p-5"><EmptyPanel title="No betting history yet" body={summary.active_bets !== "0" ? `You have ${summary.active_bets} open bet${summary.active_bets === "1" ? "" : "s"}. Analytics fill in as they're graded from final scores.` : "Place bets on Make A Bet. ROI, win rate, units, streaks and your best markets appear as they're graded."} action="Go to Make A Bet" onAction={() => onGo("Make A Bet")} /></div>
  </section>; }
  const losses = Number(summary.decisions ?? 0) - Number(summary.wins ?? 0);
  return <section><PageHeading eyebrow="PERFORMANCE" title="Analytics" subtitle="Every number comes from your graded bets." />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <MetricTile label="ROI" value={percent(summary.roi ?? 0)} icon={<Activity size={17} />} note={`${currency(summary.settled_stake ?? 0)} settled stake`} />
      <MetricTile label="Win rate" value={`${(summary.win_rate ?? 0).toFixed(1)}%`} icon={<Target size={17} />} note={`${summary.wins ?? 0}-${losses} record · ${summary.settled_bets ?? 0} graded`} />
      <MetricTile label="Units won/lost" value={`${Number(summary.total_pl ?? 0) / unit >= 0 ? "+" : ""}${(Number(summary.total_pl ?? 0) / unit).toFixed(2)}u`} icon={<Gauge size={17} />} note={`${currency(summary.total_pl ?? 0)} at ${currency(unit)} per unit`} />
      <MetricTile label="Longest win streak" value={String(summary.longest_win_streak ?? 0)} icon={<Trophy size={17} />} note={summary.current_streak ? `Current: ${summary.current_streak.length} ${summary.current_streak.type === "win" ? "win" : "loss"}${summary.current_streak.length === 1 ? "" : summary.current_streak.type === "win" ? "s" : "es"}` : "No streak yet"} />
      <MetricTile label="Best sport" value={summary.best_sport?.name ?? "—"} icon={<Trophy size={17} />} note={bestResult(summary.best_sport ?? null)} />
      <MetricTile label="Best market" value={summary.best_market?.name ?? "—"} icon={<BarChart3 size={17} />} note={bestResult(summary.best_market ?? null)} />
      <MetricTile label="Best sportsbook" value={summary.best_sportsbook?.name ?? "—"} icon={<Compass size={17} />} note={bestResult(summary.best_sportsbook ?? null)} />
      <MetricTile label="Closing line value" value={percent(Number(summary.clv_pct ?? 0))} icon={<ShieldAlert size={17} />} note="Average vs closing price" />
      <MetricTile label="Biggest win" value={summary.biggest_win ? `+${currency(summary.biggest_win.amount)}` : "—"} icon={<ArrowUpRight size={17} />} note={summary.biggest_win?.event ?? "No wins yet"} />
      <MetricTile label="Biggest loss" value={summary.biggest_loss ? currency(summary.biggest_loss.amount) : "—"} icon={<ArrowDownRight size={17} />} note={summary.biggest_loss?.event ?? "No losses yet"} />
      <MetricTile label="Net profit" value={currency(summary.total_pl ?? 0)} icon={<Wallet size={17} />} note={`This month ${currency(summary.monthly_pl ?? 0)}`} />
      <MetricTile label="Open risk" value={currency(summary.risk_exposure ?? 0)} icon={<ShieldAlert size={17} />} note={`${summary.active_bets ?? 0} open bets`} />
    </div>
    <div className="mt-4 rounded-2xl border border-line bg-panel p-5"><h3 className="text-sm font-semibold">Profit trajectory</h3><div className="mt-5">{performance ? <PerformanceChart performance={performance} period="monthly" /> : performanceLoading ? <p role="status" className="text-sm text-muted">Loading performance history…</p> : <QueryError message="Couldn’t load performance history." onRetry={onRetryPerformance} />}</div></div>
    {performance && <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-4">{groups.map((group) => <div key={group.title} className="rounded-2xl border border-line bg-panel p-5"><h3 className="text-sm font-semibold">{group.title}</h3><div className="mt-4 space-y-4">{group.data.length ? group.data.map((item) => <div key={item.name}><div className="flex justify-between text-xs"><span>{item.name}</span><span className={Number(item.profit_loss) >= 0 ? "text-accent" : "text-danger"}>{currency(item.profit_loss)}</span></div><div className="mt-1.5 flex justify-between text-[10px] text-muted"><span>{item.decisions} decisions</span><span>{Number(item.decisions) ? `${(Number(item.wins) / Number(item.decisions) * 100).toFixed(0)}% win rate` : "—"}</span></div></div>) : <p className="text-xs text-muted">No graded bets in this group.</p>}</div></div>)}</div>}
    <SimAnalytics />
  </section>;
}

const calculatorInput = "min-w-0 w-full rounded-lg border border-control bg-surface-sunken px-3 py-2.5 text-sm text-foreground";

function ParlayBuilder({ onSlip }: { onSlip: () => void }) {
  const [picks, setPicks] = useState([{ event: "", odds: "" }, { event: "", odds: "" }]);
  const [stake, setStake] = useState("25");
  const factors = picks.map((pick) => Number(pick.odds));
  const combined = factors.every((factor) => Number.isFinite(factor) && factor > 1)
    ? factors.reduce((total, factor) => total * factor, 1)
    : null;
  const oddsReady = combined !== null && Number.isFinite(combined);
  const stakeAmount = Number(stake);
  const stakeReady = stake !== "" && Number.isFinite(stakeAmount) && stakeAmount >= 0;
  const payout = oddsReady && stakeReady ? stakeAmount * combined : Number.NaN;

  return <section>
    <PageHeading eyebrow="RESEARCH" title="Parlay builder" subtitle="Calculate combined odds and potential payout for a parlay." />
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]">
      <div className="rounded-2xl border border-line bg-panel p-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div><h3 className="text-sm font-semibold">Legs</h3><p id="parlay-odds-hint" className="mt-1 text-xs text-muted">Enter decimal odds above 1 for every leg.</p></div>
          <button type="button" onClick={() => setPicks([...picks, { event: "", odds: "" }])} className="flex min-h-8 items-center gap-1 rounded-md text-xs text-accent"><Plus size={14} />Add leg</button>
        </div>
        <div className="space-y-3">{picks.map((pick, index) => <div key={index} className="grid grid-cols-[minmax(0,1fr)_minmax(4rem,6.875rem)_2rem] items-end gap-2">
          <label className="min-w-0 text-xs text-muted">Leg {index + 1} <span className="text-muted">(optional label)</span>
            <input value={pick.event} onChange={(e) => setPicks(picks.map((item, i) => i === index ? { ...item, event: e.target.value } : item))}
              className={`mt-1 ${calculatorInput}`} />
          </label>
          <label className="min-w-0 text-xs text-muted">Odds
            <input value={pick.odds} onChange={(e) => setPicks(picks.map((item, i) => i === index ? { ...item, odds: e.target.value } : item))}
              type="number" min="1.01" step="any" aria-label={`Odds for leg ${index + 1}`} aria-describedby="parlay-odds-hint"
              aria-invalid={pick.odds !== "" && !(Number(pick.odds) > 1)} className={`mt-1 ${calculatorInput}`} />
          </label>
          <button type="button" onClick={() => setPicks(picks.filter((_, i) => i !== index))} disabled={picks.length <= 2} className="grid size-8 place-items-center rounded-md text-muted enabled:hover:text-danger disabled:opacity-40" aria-label={`Remove leg ${index + 1}`}><X size={15} /></button>
        </div>)}</div>
      </div>
      <div className="rounded-2xl border border-line bg-panel p-5">
        <h3 className="text-sm font-semibold">Parlay summary</h3>
        <label className="mt-5 block text-xs text-muted">Stake ($)
          <input value={stake} onChange={(e) => setStake(e.target.value)} type="number" min="0" step="0.01" aria-invalid={stake !== "" && !stakeReady}
            aria-describedby="parlay-stake-hint" className={`mt-2 ${calculatorInput}`} />
        </label>
        <p id="parlay-stake-hint" className="mt-1 text-xs text-muted">Enter a stake of $0 or more.</p>
        <div className="my-5 space-y-4 border-y border-line py-5">
          <SummaryRow label="Combined odds" value={oddsReady ? combined.toFixed(2) : "—"} />
          <SummaryRow label="Implied probability" value={oddsReady ? `${(100 / combined).toFixed(1)}%` : "—"} />
          <SummaryRow label="Potential payout" value={Number.isFinite(payout) ? currency(payout) : "—"} />
          <SummaryRow label="Potential profit" value={Number.isFinite(payout) ? currency(payout - stakeAmount) : "—"} />
        </div>
        <button type="button" onClick={onSlip} className="mb-4 w-full rounded-lg bg-accent-solid py-2.5 text-xs font-bold text-on-accent">Find prices on Make A Bet</button>
        <p className="text-xs leading-relaxed text-muted">This estimate assumes the legs are independent. Add two or more prices to your bet slip and select Parlay to get a current quote.</p>
      </div>
    </div>
  </section>;
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return <div className="flex flex-wrap justify-between gap-2 text-xs"><span className="text-muted">{label}</span><span className="font-semibold tabular-nums">{value}</span></div>;
}

function PickAnalysis({ bankroll, bankrollFailed, onRetryBankroll }: { bankroll?: number; bankrollFailed: boolean; onRetryBankroll: () => void }) {
  const [odds, setOdds] = useState("1.91");
  const [probability, setProbability] = useState("55");
  const [kellyFraction, setKellyFraction] = useState("0.25");
  const decimalOdds = Number(odds);
  const winProb = Number(probability) / 100;
  const validOdds = Number.isFinite(decimalOdds) && decimalOdds > 1;
  const validProbability = probability !== "" && winProb >= 0 && winProb <= 1;
  const ready = validOdds && validProbability;
  const implied = validOdds ? 100 / decimalOdds : 0;
  const edge = winProb * 100 - implied;
  const ev = winProb * (decimalOdds - 1) - (1 - winProb);
  const stakePercent = ready ? Math.max(0, (winProb * decimalOdds - 1) / (decimalOdds - 1)) * Number(kellyFraction) : 0;

  return <section>
    <PageHeading eyebrow="RESEARCH" title="Pick analysis" subtitle="Estimate expected value and size a simulated wager against your available bankroll." />
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
        <h3 className="text-sm font-semibold">Your estimate</h3>
        <div className="mt-5 space-y-5">
          <div><label className="block text-xs text-muted" htmlFor="analysis-odds">Decimal odds</label>
            <input id="analysis-odds" type="number" min="1.01" step="any" value={odds} onChange={(e) => setOdds(e.target.value)}
              aria-invalid={odds !== "" && !validOdds} aria-describedby="analysis-odds-hint" className={`mt-2 ${calculatorInput}`} />
            <p id="analysis-odds-hint" className="mt-1 text-xs text-muted">Enter decimal odds above 1, for example 1.91.</p>
          </div>
          <div><label className="block text-xs text-muted" htmlFor="analysis-probability">Estimated win probability (%)</label>
            <input id="analysis-probability" type="number" min="0" max="100" step="any" value={probability} onChange={(e) => setProbability(e.target.value)}
              aria-invalid={probability !== "" && !validProbability} aria-describedby="analysis-probability-hint" className={`mt-2 ${calculatorInput}`} />
            <p id="analysis-probability-hint" className="mt-1 text-xs text-muted">Enter a percentage from 0 to 100.</p>
          </div>
          <fieldset className="min-w-0">
            <legend className="text-xs text-muted">Kelly sizing</legend>
            <div className="mt-2 grid grid-cols-3 gap-2">{[["0.25", "Quarter Kelly"], ["0.5", "Half Kelly"], ["1", "Full Kelly"]].map(([value, label]) =>
              <button key={value} type="button" onClick={() => setKellyFraction(value)} aria-pressed={kellyFraction === value} className={`min-w-0 rounded-lg border p-2 text-xs wrap-anywhere ${kellyFraction === value ? "border-selection-edge bg-accent-subtle text-accent" : "border-line text-muted"}`}>{label}</button>)}</div>
          </fieldset>
        </div>
      </div>
      <div className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
        <div className="flex items-center gap-2"><Calculator size={16} className="text-accent" /><h3 className="text-sm font-semibold">Analysis results</h3></div>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <MetricTile label="Implied probability" value={validOdds ? `${implied.toFixed(1)}%` : "—"} icon={<Compass size={16} />} />
          <MetricTile label="Your edge" value={ready ? percent(edge) : "—"} icon={<Target size={16} />} />
          <MetricTile label="Expected value per $1" value={ready && Number.isFinite(ev) ? currency(ev) : "—"} icon={<Activity size={16} />} />
          <MetricTile label="Kelly stake" value={ready && bankroll !== undefined ? currency(bankroll * stakePercent) : "—"} icon={<Wallet size={16} />} />
        </div>
        <div className="mt-4 rounded-xl border border-line bg-surface-sunken p-4">
          {bankroll === undefined ? (bankrollFailed
            ? <QueryError message="Couldn’t load available bankroll." onRetry={onRetryBankroll} />
            : <p role="status" className="text-xs text-muted">Loading available bankroll…</p>)
            : <SummaryRow label={ready ? `Recommended stake (${(stakePercent * 100).toFixed(1)}% of ${currency(bankroll)} available)` : "Recommended stake"}
                value={ready ? currency(bankroll * stakePercent) : "—"} />}
        </div>
        <p className="mt-4 text-xs leading-relaxed text-muted">Kelly sizing is sensitive to probability estimates. Fractional Kelly reduces how much of the bankroll you put at risk.</p>
      </div>
    </div>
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

/** Policies and support, once the operator has published them. */
function PolicyLinks({ className }: { className: string }) {
  const policies = useAccount().data?.features.policies;
  if (!policies || !(policies.terms || policies.privacy || policies.supportEmail)) { return null; }
  const link = "text-accent underline";
  return <p className={`flex flex-wrap gap-x-4 gap-y-1 text-[11px] ${className}`}>
    {policies.terms && <a href={policies.terms} target="_blank" rel="noreferrer" className={link}>Terms of Service</a>}
    {policies.privacy && <a href={policies.privacy} target="_blank" rel="noreferrer" className={link}>Privacy Policy</a>}
    {policies.supportEmail && <a href={`mailto:${policies.supportEmail}`} className={link}>Contact support</a>}
  </p>;
}

function HelpCenter({ onClose, onGo }: { onClose: () => void; onGo: (page: Page) => void }) {
  return <Modal onClose={onClose} aria-labelledby="help-title" className="w-full max-w-2xl rounded-2xl border border-line bg-panel p-5 text-foreground sm:p-7">
      <div className="mb-5 flex items-center justify-between"><div><h2 id="help-title" className="font-display text-xl font-bold">How SharpStats works</h2></div><ModalCloseButton onClose={onClose} label="Close help center" /></div>
      <div className="mb-4 rounded-xl border border-accent-border bg-accent-subtle p-3 text-[11px] leading-relaxed text-secondary"><p className="font-semibold text-accent">Research Bankroll</p><p className="mt-1">Every profile starts with $500 and earns research credits by reviewing games, injuries, line movement and prices. Use it to track how your decisions and strategies perform over time. It&apos;s a virtual balance: it can&apos;t be bought or withdrawn.</p></div>
      <div className="grid gap-2 sm:grid-cols-2">{HELP_TOPICS.map((topic) => <button key={topic.page} type="button" onClick={() => onGo(topic.page)} className="rounded-xl border border-line bg-surface-inset p-3 text-left hover:border-accent-border"><p className="text-xs font-semibold text-foreground">{topic.title}</p><p className="mt-1 text-[11px] leading-relaxed text-muted">{topic.body}</p><p className="mt-2 text-[10px] font-semibold text-accent">Open {topic.page} <span aria-hidden="true" className="inline-block rtl:-scale-x-100">→</span></p></button>)}</div>
      <div className="mt-4 rounded-xl border border-line bg-surface-inset p-3 text-[11px] text-muted"><p className="font-semibold text-foreground">Shortcuts</p><p className="mt-1"><kbd className="rounded-sm border border-line px-1">⌘ K</kbd> / <kbd className="rounded-sm border border-line px-1">Ctrl K</kbd> search your bets · <kbd className="rounded-sm border border-line px-1">Esc</kbd> close dialogs</p></div>
      <div className="mt-3 rounded-xl border border-warning-border bg-warning-subtle p-3 text-[11px] leading-relaxed text-muted"><p className="font-semibold text-warning">If you bet for real</p><p className="mt-1">SharpStats is a research tool, not financial advice. If gambling stops being fun, call or text 1-800-GAMBLER (US) or visit <a href="https://www.ncpgambling.org" target="_blank" rel="noreferrer" className="text-accent underline">ncpgambling.org</a>.</p></div>
      <div className="mt-3 rounded-xl border border-line bg-surface-inset p-3 text-[11px] leading-relaxed text-muted"><p className="font-semibold text-foreground">Community rules</p><ul className="mt-1 list-disc space-y-0.5 ps-4"><li>Be honest about your record. Don&apos;t promise wins or profits.</li><li>Say when someone pays you to recommend a sportsbook or product.</li><li>No harassment, spam, scams or pretending to be someone else.</li><li>Report anything that breaks these rules. Moderators can remove content and restrict accounts.</li></ul></div>
      <PolicyLinks className="mt-3" />
  </Modal>;
}

/** Avatar menu: account, settings, theme and the two reset actions. */
function ProfileMenu({ signedIn, initial, label, dark, onTheme, onGo, onCommunity, onResetBankroll, onResetAll }: {
  signedIn: boolean; initial: string; label: string; dark: boolean; onTheme: () => void; onGo: (page: string) => void; onCommunity: () => void; onResetBankroll: () => void; onResetAll: () => void;
}) {
  const [open, setOpen] = useState(false);
  const paused = useUpdatesPaused();
  const setPaused = useSetUpdatesPaused();
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) { return; }
    const close = (event: MouseEvent | KeyboardEvent) => {
      // oxlint-disable-next-line @nkzw/no-instanceof -- Distinguish keyboard and pointer events in the menu close handler.
      if (event instanceof KeyboardEvent) {
        if (event.key === "Escape" && !document.querySelector("dialog[open]") && ref.current?.contains(document.activeElement)) {
          setOpen(false);
          trigger.current?.focus();
        }
      } else if (!ref.current?.contains(event.target as Node)) { setOpen(false); }
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", close);
    return () => { window.removeEventListener("mousedown", close); window.removeEventListener("keydown", close); };
  }, [open]);
  const item = "flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-xs text-secondary hover:bg-surface-hover hover:text-foreground";
  const run = (action: () => void) => () => { setOpen(false); trigger.current?.focus(); action(); };
  return <div ref={ref} className="relative ml-1">
    <button ref={trigger} type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={open ? "profile-actions" : undefined} aria-label="Profile menu" className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-selected text-xs font-bold text-accent">{initial}</button>
    {open && <div id="profile-actions" className="elevated-popover absolute end-0 top-10 z-50 max-h-[calc(100dvh-5rem)] w-60 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-xl border border-transparent bg-panel py-1">
      {label && <button type="button" onClick={run(onCommunity)} className="block w-full border-b border-line px-3 py-2.5 text-left"><span className="block truncate text-xs font-semibold text-foreground">{label}</span><span className="block text-[10px] text-muted">{signedIn ? "Signed in" : "Anonymous profile in this browser"}</span></button>}
      <button type="button" onClick={run(() => onGo("Account"))} className={item}><CircleUser size={14} />{signedIn ? "Account" : "Sign in or create an account"}</button>
      <button type="button" onClick={run(() => onGo("Settings"))} className={item}><Settings2 size={14} />Settings</button>
      <button type="button" onClick={run(() => { onGo("Settings"); requestAnimationFrame(() => {
        const preferences = document.getElementById("preferences");
        preferences?.focus({ preventScroll: true });
        preferences?.scrollIntoView({ block: "start" });
      }); })} className={item}><SlidersHorizontal size={14} />Preferences</button>
      <button type="button" onClick={run(onTheme)} className={item}>{dark ? <Sun size={14} /> : <Moon size={14} />}Theme: {dark ? "switch to light" : "switch to dark"}</button>
      <button type="button" onClick={run(() => setPaused(!paused))} className={item}><Activity size={14} />{paused ? "Resume automatic updates" : "Pause automatic updates"}</button>
      <div className="my-1 border-t border-line" />
      <button type="button" onClick={run(onResetBankroll)} className={item}><RotateCcw size={14} />Reset Bankroll</button>
      <button type="button" onClick={run(onResetAll)} className={`${item} text-danger hover:text-danger`}><Trash2 size={14} />Reset Application Data</button>
    </div>}
  </div>;
}

/**
 * Dashboard widget: each league's pick from Games of the Day. Uses preview mode, which never spends
 * Odds API credits: it shows the last computed picks (the full page loads anything missing).
 */
function GamesOfDayWidget({ onGo }: { onGo: (page: string) => void }) {
  const query = useQuery({ queryKey: ["games-of-the-day", "preview"], queryFn: () => api.gamesOfDay({ preview: true }), refetchInterval: useRefreshInterval(15 * 60_000), staleTime: 60_000 });
  const short: Record<string, string> = { nba: "NBA", nfl: "NFL", mlb: "MLB", nhl: "NHL", ncaab: "NCAA" };
  return <div className="mt-4 rounded-2xl border border-line bg-panel p-4 sm:p-5">
    <div className="mb-3 flex items-center justify-between"><div className="flex items-center gap-2"><Flame size={16} className="text-accent" /><p className="text-sm font-semibold">Games of the Day</p></div><button type="button" onClick={() => onGo("Games of the Day")} className="text-[11px] font-semibold text-accent">View all <span aria-hidden="true" className="inline-block rtl:-scale-x-100">→</span></button></div>
    {query.isPending ? <p role="status" className="text-xs text-muted">Loading picks…</p> : query.isError && !query.data ? <QueryError message="Couldn’t load picks." onRetry={() => void query.refetch()} /> : <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">{(query.data?.leagues ?? []).map((league) => {
      const pick = league.gameOfDay?.recommended ?? league.bestBets.overall;
      return <button key={league.league} type="button" onClick={() => onGo("Games of the Day")} className="rounded-xl border border-line bg-surface-inset p-3 text-left hover:border-accent-border">
        <p className="text-[10px] font-bold tracking-wider text-accent">{short[league.league]} PICK</p>
        {pick ? <><p className="mt-1 text-xs font-bold text-foreground">{pick.label} <span className="font-semibold text-muted">{pick.american > 0 ? `+${pick.american}` : pick.american}</span></p><p className="mt-0.5 text-xs wrap-anywhere text-muted">{pick.game.label}</p><p className="mt-1 text-[10px] text-accent">{"★".repeat(pick.stars)}<span className="text-muted">{"★".repeat(5 - pick.stars)}</span> <span className="text-muted">{pick.rating} · EV {(pick.ev * 100).toFixed(1)}%</span></p></>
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
      const reports = results.flatMap((result) => result.status === "fulfilled" ? [result.value.impacts.length] : []);
      if (!reports.length) { throw new Error("Injury reports are unavailable"); }
      return { total: reports.reduce((total, count) => total + count, 0), partial: reports.length < LEAGUES.length };
    },
    staleTime: 5 * 60_000,
  });
  const priced = books.data?.sportsbooks.filter((book) => book.prices > 0).length;
  const cards = [
    { page: "Odds screen", title: "Odds", icon: <Compass size={17} />, value: books.data ? `${priced} sportsbook${priced === 1 ? "" : "s"} with live prices` : books.error ? "Odds unavailable right now" : "Checking sportsbooks…" },
    { page: "Stats", title: "Stats", icon: <Trophy size={17} />, value: "Leaders, players, teams and comparisons for NBA, NFL, MLB, NHL and NCAAB" },
    { page: "Injury report", title: "Injury report", icon: <HeartPulse size={17} />, value: injuries.data ? `${injuries.data.total} key injur${injuries.data.total === 1 ? "y" : "ies"}${injuries.data.partial ? " in available reports" : " across the leagues"}` : injuries.isError ? "Injury reports unavailable" : "Loading injuries…" },
  ];
  return <div className="mt-4 grid gap-3 md:grid-cols-3">{cards.map((card) => <button key={card.page} type="button" onClick={() => onGo(card.page)} className="flex items-start gap-3 rounded-2xl border border-line bg-panel p-4 text-left hover:border-accent-border">
    <span className="rounded-lg bg-accent-subtle p-2 text-accent">{card.icon}</span>
    <span className="min-w-0"><span className="block text-sm font-semibold text-foreground">{card.title} <span aria-hidden="true" className="inline-block text-accent rtl:-scale-x-100">→</span></span><span className="mt-1 block text-[11px] leading-relaxed text-muted">{card.value}</span><span className="mt-1 block text-[10px] font-semibold text-accent">+$25 research credit a day</span></span>
  </button>)}</div>;
}

export default App;
