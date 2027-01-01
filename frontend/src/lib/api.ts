import { deviceId } from "./device";
import { restartAs, sessionToken } from "./session";
import { resolveApiUrl } from "./apiUrl";
import type { GamesOfDayResponse } from "./gotdTypes";
import type { RewardsSummary } from "./rewardTypes";
import type {
  Bankroll,
  Bet,
  OddsMovement,
  Performance,
  ResearchData,
  Summary,
  User,
} from "./types";
import type { FavoriteInput, FavoriteStat, League, LeagueStats, PlayerProfile, StatsWindow, TeamProfile } from "./statsTypes";
import type {
  AlertRule, AlertRuleInput, AlertType, ArbitrageData, BoardQuery, ClvData, EvData, GameDetail, OddsDiagnostics, HistoryData, MovementData, OddsAlert,
  OddsBoard, OddsFavorite, OddsSport, PropsData, SearchResult, SportsbookRow,
} from "./oddsTypes";
import type { LiveGameDetail, LiveGamesResponse, LivePlayer } from "./liveTypes";
import type { BankrollHistory, BankrollOverview, ConferenceStanding, GradeResult, NcaaFutures, NcaaRankings, NcaaStats, SimAnalytics, SlipQuote, SlipRequest, Wager } from "./simTypes";
import type { AccountStatus, AdminCreator, AdminPayments, AdminPick, AdminReport, AdminRevenue, AdminUser, AuditEntry, DiscoverPage, DiscoverQuery, MySubscriptions, PicksPage, PicksQuery, PlanView, PlatformSettings, PreferredMarket, PublishPick, ReportInput, Revision, SocialLink, Studio, StudioEarnings, StudioSubscribers } from "./marketTypes";
import type { InjuryImpactList, InjuryQuery, InjuryReport, PlayerInjuryProfile, TeamInjuries } from "./injuryTypes";
import type { Achievements, AppNotification, BookRow, ChatMessage, CommentView, FeedFilter, FeedItem, GameChat, LeaderboardData, LeaderMetric, LeaderPeriod, LiveBet, LiveReaction, MyProfile, NotificationType, PostView, ProfileSummary, PublicProfile, Reaction, Visibility } from "./socialTypes";

const configuredApiUrl: unknown = import.meta.env.VITE_API_URL;
const API_URL = resolveApiUrl(typeof configuredApiUrl === "string" ? configuredApiUrl : undefined, window.location.hostname);

async function fetchApi(path: string, options: RequestInit): Promise<Response> {
  try {
    const response = await fetch(`${API_URL}${path}`, options);
    if (!response.ok) {
      console.error("API Error", { path, status: response.status, apiUrl: API_URL });
    }
    return response;
  } catch (error) {
    if (options.signal?.aborted) { throw error; }
    console.error("API Error", { path, status: 0, apiUrl: API_URL });
    throw new Error("Couldn’t connect to SharpStats. Check your connection and try again.", { cause: error });
  }
}

/** Requests identify the signed-in account, or this browser's anonymous profile when there isn't one. */
function profileHeaders(init?: HeadersInit): Headers {
  const headers = new Headers(init);
  const token = sessionToken();
  if (token) { headers.set("Authorization", `Bearer ${token}`); } else { headers.set("X-SharpStats-Device", deviceId()); }
  return headers;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = profileHeaders(init.headers);
  // oxlint-disable-next-line @nkzw/no-instanceof -- Detect the browser FormData class before setting a JSON header.
  if (!(init.body instanceof FormData)) { headers.set("Content-Type", "application/json"); }
  const response = await fetchApi(path, { ...init, headers });
  // An ended session can't load anything, so go back to signed out and offer the sign-in form.
  if (response.status === 401 && headers.has("Authorization") && sessionToken()) { restartAs(null, "/account?ended=1"); }
  if (!response.ok) {
    if (response.status === 429) { throw new Error("Too many requests. Wait a moment and try again."); }
    const body: unknown = await response.json().catch(() => null);
    const message = body && typeof body === "object" && "error" in body && typeof body.error === "string" ? body.error : undefined;
    // 502/503 carry a written-for-users provider message ("The injury report provider is unavailable…"); 500s may not.
    if (response.status >= 500) { throw new Error(message && (response.status === 502 || response.status === 503) ? message : "SharpStats is temporarily unavailable. Try again."); }
    if (message === "Invalid request") { throw new Error("Check the information you entered and try again."); }
    throw new Error(message ?? "Couldn’t complete the request. Try again.");
  }
  if (response.status === 204) { return undefined as T; }
  return response.json() as Promise<T>;
}

/** Opens a streaming response (Server-Sent Events over fetch, so the device header can be sent). */
async function stream(path: string, signal: AbortSignal): Promise<ReadableStream<Uint8Array>> {
  // A page kept in the browser's back/forward cache would hold its stream open, and browsers allow few connections per
  // site. Leaving closes it; if the page is shown again, the caller reconnects as it does after any dropped stream.
  const controller = new AbortController();
  const close = () => controller.abort();
  signal.addEventListener("abort", close, { once: true });
  window.addEventListener("pagehide", close, { once: true });
  const response = await fetch(`${API_URL}${path}`, { headers: profileHeaders({ Accept: "text/event-stream" }), signal: controller.signal });
  if (!response.ok || !response.body) { throw new Error(`Stream failed (${response.status})`); }
  return response.body;
}

function query(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "" || value === false) { continue; }
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

const tzOffset = () => new Date().getTimezoneOffset();

export const api = {
  bets: (search = "") => request<{ bets: Array<Bet> }>(`/bets${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  // Simulated betting (no real-money wagers).
  quoteSlip: (slip: SlipRequest) => request<SlipQuote>("/bet-slip/quote", { method: "POST", body: JSON.stringify(slip) }),
  placeSlip: (slip: SlipRequest) => request<{ slipId: string; wagerIds: Array<string>; quote: SlipQuote; bankroll: BankrollOverview }>("/bet-slip", { method: "POST", body: JSON.stringify(slip) }),
  openBets: () => request<{ wagers: Array<Wager>; bankroll: BankrollOverview }>("/open-bets"),
  gradeOpenBets: () => request<GradeResult>("/open-bets/grade", { method: "POST" }),
  voidWager: (id: string) => request<{ bankroll: BankrollOverview }>(`/open-bets/${id}/void`, { method: "POST" }),
  settleWager: (id: string, result: "won" | "lost" | "push") => request<{ bankroll: BankrollOverview }>(`/open-bets/${id}/settle`, { method: "POST", body: JSON.stringify({ result }) }),
  simBets: (status: "settled" | "open" = "settled") => request<{ wagers: Array<Wager> }>(`/sim/bets${query({ status, limit: 100 })}`),
  simAnalytics: () => request<SimAnalytics>("/sim/analytics"),
  bankrollHistory: () => request<BankrollHistory>("/bankroll/history"),
  /** Games of the Day. `preview` (dashboard) never spends Odds API credits; `refresh` rebuilds and loads props. */
  gamesOfDay: (options: { preview?: boolean; refresh?: boolean } = {}) => request<GamesOfDayResponse>(`/games-of-the-day${query({ preview: options.preview, refresh: options.refresh })}`),
  /** Reset Bankroll: back to $500 with no wagers, ledger or rewards. */
  resetBankroll: () => request<{ bankroll: BankrollOverview }>("/bankroll/reset", { method: "POST" }),
  /** Reset Application Data: deletes this browser's anonymous profile on the server. */
  deleteProfile: () => request<void>("/profile", { method: "DELETE" }),
  // Simulated bankroll economy: research rewards and daily missions (also records the daily login reward).
  rewards: () => request<RewardsSummary>("/rewards"),
  // NCAA Division I men's basketball.
  ncaaRankings: () => request<NcaaRankings>("/ncaa/rankings"),
  ncaaStats: (conference?: string) => request<NcaaStats>(`/ncaa/stats${query({ conference })}`),
  ncaaConferences: (conference?: string) => request<{ conferences: Array<ConferenceStanding> }>(`/ncaa/conferences${query({ conference })}`),
  ncaaFutures: () => request<NcaaFutures>("/ncaa/futures"),
  summary: () => request<Summary>("/analytics/summary"),
  performance: () => request<Performance>("/analytics/performance"),
  bankroll: () => request<{ bankroll: Bankroll }>("/bankroll"),
  saveBankroll: (data: Pick<Bankroll, "unit_size">) => request<{ bankroll: Bankroll }>("/bankroll", { method: "PUT", body: JSON.stringify(data) }),
  profile: () => request<{ user: User }>("/profile"),
  saveProfile: (username: string) => request<{ user: User }>("/profile", { method: "PUT", body: JSON.stringify({ username }) }),
  sportsbooks: () => request<{ sportsbooks: Array<{ id: number; name: string; region: string; favorite: boolean }> }>("/sportsbooks"),
  favorite: (id: number, favorite: boolean) => request<{ favorite: boolean }>(`/sportsbooks/${id}/favorite`, { method: "PUT", body: JSON.stringify({ favorite }) }),
  marketScan: (sport = "basketball_nba", includeProps = false) => request<ResearchData>(`/odds/scan?sport=${encodeURIComponent(sport)}&includeProps=${includeProps}`),
  marketSnapshots: () => request<{ movements: Array<OddsMovement> }>("/odds/snapshots"),
  oddsModel: () => request<{ algorithm: string; status: string; sampleSize: number; minimumSampleSize: number; brierScore: number | null; message: string }>("/odds/model"),
  oddsRisk: () => request<{ bankroll: Bankroll; openStake: number; exposurePercent: number; portfolioRiskLimit: number; availableRiskBudget: number; unitCap: number }>("/odds/risk"),
  stats: (league: League, window: StatsWindow = "season") => request<LeagueStats>(`/stats/${league}?window=${window}`),
  refreshStats: (league: League, window: StatsWindow = "season") => request<LeagueStats>(`/stats/${league}/refresh?window=${window}`, { method: "POST" }),
  statsPlayer: (league: League, id: string, window: StatsWindow = "season", refresh = false) =>
    request<PlayerProfile>(`/stats/player/${encodeURIComponent(id)}?league=${league}&window=${window}${refresh ? "&refresh=true" : ""}`),
  statsTeam: (league: League, id: string, refresh = false) =>
    request<TeamProfile>(`/stats/team/${encodeURIComponent(id)}?league=${league}${refresh ? "&refresh=true" : ""}`),
  statsFavorites: () => request<{ favorites: Array<FavoriteStat> }>("/stats/favorites"),
  setStatsFavorite: (favorite: FavoriteInput) => request<{ favorite: boolean }>("/stats/favorites", { method: "PUT", body: JSON.stringify(favorite) }),
  oddsBoard: (params: BoardQuery) => request<OddsBoard>(`/odds${query({ ...params, tzOffset: params.date ? tzOffset() : undefined })}`),
  oddsRefresh: (sport: OddsSport) => request<OddsBoard>(`/odds/refresh${query({ sport })}`, { method: "POST" }),
  oddsLive: (sport: OddsSport) => request<OddsBoard>(`/odds/live${query({ sport })}`),
  oddsGame: (sport: OddsSport, id: string, props = false) => request<GameDetail>(`/odds/game/${encodeURIComponent(id)}${query({ sport, props })}`),
  oddsMovement: (sport: OddsSport, gameId?: string, hours = 24) => request<MovementData>(`/odds/movement${query({ sport, gameId, hours })}`),
  oddsHistory: (sport: OddsSport, sideId: string, book?: string) => request<HistoryData>(`/odds/history${query({ sport, sideId, book })}`),
  oddsEv: (sport: OddsSport, minEv = 0.005, market?: string, book?: string) => request<EvData>(`/odds/ev${query({ sport, minEv, market, book })}`),
  oddsArbitrage: (sport: OddsSport, total = 100) => request<ArbitrageData>(`/odds/arbitrage${query({ sport, total })}`),
  oddsProps: (params: { sport: OddsSport; gameId?: string; market?: string; player?: string; team?: string; book?: string; date?: string; type?: "ou" | "yes" }) =>
    request<PropsData>(`/odds/player-props${query({ ...params, tzOffset: params.date ? tzOffset() : undefined })}`),
  oddsDiagnostics: () => request<OddsDiagnostics>("/odds/diagnostics"),
  oddsSportsbooks: () => request<{ mode: string; sportsbooks: Array<SportsbookRow> }>("/odds/sportsbooks"),
  oddsSearch: (q: string) => request<{ results: Array<SearchResult> }>(`/odds/search${query({ q })}`),
  oddsAlerts: (params: { sport?: OddsSport; types?: Array<AlertType>; mine?: boolean; hours?: number }) =>
    request<{ alerts: Array<OddsAlert>; rules: Array<AlertRule> }>(`/odds/alerts${query({ sport: params.sport, types: params.types?.join(","), mine: params.mine, hours: params.hours })}`),
  createAlertRule: (rule: AlertRuleInput) => request<{ rule: AlertRule }>("/odds/alerts/rules", { method: "POST", body: JSON.stringify(rule) }),
  updateAlertRule: (id: number, active: boolean) => request<{ rule: AlertRule }>(`/odds/alerts/rules/${id}`, { method: "PATCH", body: JSON.stringify({ active }) }),
  deleteAlertRule: (id: number) => request<void>(`/odds/alerts/rules/${id}`, { method: "DELETE" }),
  oddsFavorites: () => request<{ favorites: Array<OddsFavorite> }>("/odds/favorites"),
  setOddsFavorite: (favorite: OddsFavorite, enabled: boolean) => request<{ favorite: boolean }>("/odds/favorites", { method: "PUT", body: JSON.stringify({ ...favorite, favorite: enabled }) }),
  oddsClv: () => request<ClvData>("/odds/clv"),
  oddsStream: (sport: OddsSport, signal: AbortSignal) => stream(`/odds/stream${query({ sport })}`, signal),
  liveGames: (league: League, refresh = false) => request<LiveGamesResponse>(`/live-games${query({ league, refresh })}`),
  liveGame: (league: League, id: string, refresh = false) => request<LiveGameDetail>(`/live-games/${encodeURIComponent(id)}${query({ league, refresh })}`),
  livePlayer: (league: League, gameId: string, playerId: string, stat?: string, line?: number) =>
    request<LivePlayer>(`/live-games/player/${encodeURIComponent(playerId)}${query({ league, gameId, stat, line })}`),
  injuries: (params: InjuryQuery) => request<InjuryReport>(`/injuries${query({ ...params, status: params.status?.join(","), updated: params.updated === "all" ? undefined : params.updated })}`),
  injuryPlayer: (league: League, id: string) => request<PlayerInjuryProfile>(`/injuries/player/${encodeURIComponent(id)}${query({ league })}`),
  injuryTeam: (league: League, id: string) => request<TeamInjuries>(`/injuries/team/${encodeURIComponent(id)}${query({ league })}`),
  socialMe: () => request<MyProfile>("/social/me"),
  updateSocialMe: (changes: Partial<{ handle: string; bio: string; avatarUrl: string | null; favoriteSports: Array<League>; preferredMarkets: Array<PreferredMarket>; isPublic: boolean; onboardingDismissed: boolean }>) => request<MyProfile>("/social/me", { method: "PUT", body: JSON.stringify(changes) }),
  achievements: () => request<Achievements>("/social/achievements"),
  publicProfile: (handle: string) => request<PublicProfile>(`/social/profiles/${encodeURIComponent(handle)}`),
  searchProfiles: (q: string) => request<{ profiles: Array<ProfileSummary> }>(`/social/profiles/search${query({ q })}`),
  followList: (handle: string, direction: "followers" | "following") => request<{ profiles: Array<ProfileSummary> }>(`/social/profiles/${encodeURIComponent(handle)}/${direction}`),
  follow: (handle: string, following: boolean) => request<{ following: boolean }>(`/social/follows/${encodeURIComponent(handle)}`, { method: "PUT", body: JSON.stringify({ following }) }),
  feed: (scope: "following" | "all", filter: FeedFilter, league?: League) => request<{ items: Array<FeedItem> }>(`/social/feed${query({ scope, filter, league })}`),
  picks: (sort: string, scope: "following" | "all" = "all") => request<{ picks: Array<PostView> }>(`/social/picks${query({ sort, scope })}`),
  sharedBets: () => request<{ shared: Record<string, number> }>("/social/picks/shared-bets"),
  sharePick: (betId: number, body: string, visibility: Visibility) => request<{ post: PostView }>("/social/picks", { method: "POST", body: JSON.stringify({ betId, body, visibility }) }),
  createPost: (body: string, visibility: Visibility) => request<{ post: PostView }>("/social/posts", { method: "POST", body: JSON.stringify({ body, visibility }) }),
  post: (id: number) => request<{ post: PostView }>(`/social/posts/${id}`),
  deletePost: (id: number) => request<void>(`/social/posts/${id}`, { method: "DELETE" }),
  react: (id: number, reaction: Reaction, enabled: boolean) => request<{ post: PostView }>(`/social/posts/${id}/reactions`, { method: "PUT", body: JSON.stringify({ reaction, enabled }) }),
  comments: (id: number) => request<{ comments: Array<CommentView> }>(`/social/posts/${id}/comments`),
  addComment: (id: number, body: string) => request<{ comment: CommentView }>(`/social/posts/${id}/comments`, { method: "POST", body: JSON.stringify({ body }) }),
  deleteComment: (id: number) => request<void>(`/social/comments/${id}`, { method: "DELETE" }),
  leaderboard: (metric: LeaderMetric, period: LeaderPeriod, scope: "global" | "following") => request<LeaderboardData>(`/social/leaderboards${query({ metric, period, scope })}`),
  bookLeaderboard: (period: LeaderPeriod) => request<{ period: LeaderPeriod; books: Array<BookRow> }>(`/social/leaderboards/sportsbooks${query({ period })}`),
  notifications: (limit = 30) => request<{ notifications: Array<AppNotification>; unread: number }>(`/notifications${query({ limit })}`),
  markNotificationsRead: (ids: Array<number> | "all") => request<{ updated: number }>("/notifications/read", { method: "POST", body: JSON.stringify(ids === "all" ? { all: true } : { ids }) }),
  notificationPreferences: () => request<{ preferences: Record<NotificationType, boolean> }>("/notifications/preferences"),
  setNotificationPreferences: (changes: Partial<Record<NotificationType, boolean>>) => request<{ preferences: Record<NotificationType, boolean> }>("/notifications/preferences", { method: "PUT", body: JSON.stringify(changes) }),
  realtimeStream: (topic: string | null, signal: AbortSignal) => stream(`/realtime/stream${query({ topic })}`, signal),
  gameChat: (league: League, id: string) => request<GameChat>(`/live-games/${encodeURIComponent(id)}/chat${query({ league })}`),
  sendChat: (league: League, id: string, body: string) => request<{ message: ChatMessage }>(`/live-games/${encodeURIComponent(id)}/chat`, { method: "POST", body: JSON.stringify({ league, body }) }),
  reactLive: (league: League, id: string, reaction: LiveReaction, playId?: string | null) => request<{ added: boolean }>(`/live-games/${encodeURIComponent(id)}/reactions`, { method: "POST", body: JSON.stringify({ league, reaction, playId: playId ?? null }) }),
  deleteChat: (messageId: number) => request<void>(`/live-games/chat/${messageId}`, { method: "DELETE" }),
  myLiveBets: (league: League, id: string) => request<{ bets: Array<LiveBet> }>(`/live-games/${encodeURIComponent(id)}/my-bets${query({ league })}`),
  premiumInterest: () => request<{ interested: boolean }>("/creators/premium-interest"),
  setPremiumInterest: (interested: boolean) => request<{ interested: boolean }>("/creators/premium-interest", { method: "PUT", body: JSON.stringify({ interested }) }),
  // Optional account.
  account: () => request<AccountStatus>("/account"),
  register: (email: string, password: string) => request<{ token: string; verificationSent: boolean }>("/account/register", { method: "POST", body: JSON.stringify({ email, password, over21: true }) }),
  login: (email: string, password: string) => request<{ token: string }>("/account/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  logout: () => request<void>("/account/logout", { method: "POST" }),
  forgotPassword: (email: string) => request<{ sent: boolean }>("/account/forgot", { method: "POST", body: JSON.stringify({ email }) }),
  resetPassword: (token: string, password: string) => request<{ token: string }>("/account/reset", { method: "POST", body: JSON.stringify({ token, password }) }),
  changePassword: (current: string, next: string) => request<{ token: string }>("/account/password", { method: "POST", body: JSON.stringify({ current, next }) }),
  verifyEmail: (token: string) => request<{ verified: boolean }>("/account/verify-email", { method: "POST", body: JSON.stringify({ token }) }),
  resendVerification: () => request<{ sent: boolean }>("/account/resend-verification", { method: "POST" }),
  // Published picks. Premium contents are only in the response when this viewer has access.
  publishedPicks: (params: PicksQuery) => request<PicksPage>(`/picks${query({ ...params })}`),
  publishPick: (pick: PublishPick) => request<{ post: PostView }>("/picks", { method: "POST", body: JSON.stringify(pick) }),
  savePick: (id: number, saved: boolean) => request<{ post: PostView }>(`/picks/${id}/save`, { method: "PUT", body: JSON.stringify({ saved }) }),
  pickRevisions: (id: number) => request<{ revisions: Array<Revision> }>(`/picks/${id}/revisions`),
  revisePick: (id: number, analysis: string, reason: string) => request<{ post: PostView }>(`/picks/${id}/revisions`, { method: "POST", body: JSON.stringify({ analysis, reason }) }),
  gradeOwnPick: (id: number, result: "win" | "loss" | "push" | "void") => request<{ post: PostView }>(`/picks/${id}/result`, { method: "POST", body: JSON.stringify({ result }) }),
  // Creators and subscriptions.
  discoverCreators: (params: DiscoverQuery) => request<DiscoverPage>(`/creators${query({ ...params })}`),
  socialLinks: () => request<{ links: Array<SocialLink> }>("/social/links"),
  saveSocialLinks: (links: Array<SocialLink>) => request<{ links: Array<SocialLink> }>("/social/links", { method: "PUT", body: JSON.stringify({ links }) }),
  report: (input: ReportInput) => request<{ received: boolean }>("/social/reports", { method: "POST", body: JSON.stringify(input) }),
  emailPreferences: () => request<{ preferences: Partial<Record<NotificationType, boolean>> }>("/notifications/email-preferences"),
  setEmailPreferences: (changes: Partial<Record<NotificationType, boolean>>) => request<{ preferences: Partial<Record<NotificationType, boolean>> }>("/notifications/email-preferences", { method: "PUT", body: JSON.stringify(changes) }),
  studio: () => request<Studio>("/creator-studio"),
  applyAsCreator: (input: { headline: string; application: string; disclosure: string }) => request<Studio>("/creator-studio/apply", { method: "POST", body: JSON.stringify({ ...input, acceptTerms: true }) }),
  updateCreator: (input: { headline: string; disclosure: string }) => request<Studio>("/creator-studio/profile", { method: "PUT", body: JSON.stringify(input) }),
  setPlan: (plan: { name: string; description: string; priceCents: number; trialDays: number } | null) => request<{ plan: PlanView | null }>("/creator-studio/plan", { method: "PUT", body: JSON.stringify({ plan }) }),
  studioSubscribers: (offset = 0) => request<StudioSubscribers>(`/creator-studio/subscribers${query({ offset })}`),
  studioEarnings: (offset = 0) => request<StudioEarnings>(`/creator-studio/earnings${query({ offset })}`),
  grantAccess: (handle: string, days: number) => request<StudioSubscribers>("/creator-studio/grants", { method: "POST", body: JSON.stringify({ handle, days }) }),
  revokeAccess: (handle: string) => request<void>(`/creator-studio/grants/${encodeURIComponent(handle)}`, { method: "DELETE" }),
  payoutAccount: () => request<{ url: string }>("/creator-studio/payout-account", { method: "POST" }),
  subscriptions: () => request<MySubscriptions>("/subscriptions"),
  /** Returns Stripe's hosted checkout page. The price comes from the plan on the server. */
  startCheckout: (planId: number) => request<{ url: string }>("/subscriptions/checkout", { method: "POST", body: JSON.stringify({ planId, acceptRecurring: true }) }),
  billingPortal: () => request<{ url: string }>("/subscriptions/portal", { method: "POST" }),
  setCancellation: (id: number, cancel: boolean) => request<MySubscriptions>(`/subscriptions/${id}/cancellation`, { method: "PUT", body: JSON.stringify({ cancel }) }),
  // Administration (the API answers 404 to everyone else).
  adminRevenue: () => request<AdminRevenue>("/admin/revenue"),
  adminUsers: (q: string, offset = 0) => request<{ users: Array<AdminUser> }>(`/admin/users${query({ q, offset })}`),
  adminRestrict: (id: number, reason: string | null) => request<void>(`/admin/users/${id}/restriction`, { method: "PUT", body: JSON.stringify({ reason }) }),
  adminCreators: (status?: string) => request<{ creators: Array<AdminCreator> }>(`/admin/creators${query({ status })}`),
  adminReviewCreator: (id: number, status: "approved" | "rejected" | "suspended", note: string) => request<void>(`/admin/creators/${id}/status`, { method: "PUT", body: JSON.stringify({ status, note }) }),
  adminReports: (status: string) => request<{ reports: Array<AdminReport>; suspicious: Array<{ userId: number; handle: string; signal: string; count: number }> }>(`/admin/reports${query({ status })}`),
  adminResolveReport: (id: number, action: "dismiss" | "remove_content" | "none", note: string) => request<void>(`/admin/reports/${id}/resolve`, { method: "POST", body: JSON.stringify({ action, note }) }),
  adminPicks: (offset = 0) => request<{ picks: Array<AdminPick> }>(`/admin/picks${query({ offset })}`),
  adminCorrectResult: (id: number, result: "win" | "loss" | "push" | "void", reason: string) => request<void>(`/admin/picks/${id}/result`, { method: "POST", body: JSON.stringify({ result, reason }) }),
  adminPayments: (offset = 0) => request<AdminPayments>(`/admin/payments${query({ offset })}`),
  adminRefund: (id: number, input: { amountCents: number | null; endAccess: boolean; reason: string }) => request<void>(`/admin/payments/${id}/refund`, { method: "POST", body: JSON.stringify(input) }),
  adminSettings: () => request<{ settings: PlatformSettings }>("/admin/settings"),
  adminSaveSettings: (settings: PlatformSettings) => request<{ settings: PlatformSettings }>("/admin/settings", { method: "PUT", body: JSON.stringify(settings) }),
  adminAudit: (offset = 0) => request<{ entries: Array<AuditEntry> }>(`/admin/audit${query({ offset })}`),
  injuryImpact: (league: League, min?: number, limit?: number) => request<InjuryImpactList>(`/injuries/impact${query({ league, min, limit })}`),
};
