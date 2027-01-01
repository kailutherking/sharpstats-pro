import type { OddsSport } from "./oddsTypes";
import type { PostView } from "./socialTypes";

export type PickAccess = "free" | "premium";
export type PickResult = "pending" | "win" | "loss" | "push" | "void";
export type PreviewField = "event" | "market" | "eventStart" | "odds" | "sportsbook" | "units";
export type PreferredMarket = "moneyline" | "spread" | "total" | "team_total" | "player_prop";
export type Platform = "instagram" | "x" | "discord" | "tiktok" | "youtube" | "twitch" | "facebook" | "threads" | "website";
export interface SocialLink { platform: Platform; url: string; username: string; isPublic: boolean }

export interface PaymentsState { enabled: boolean; mode: "off" | "test" | "live"; reason: string }
export interface PlanView { id: number; name: string; description: string; priceCents: number; currency: string; trialDays: number }
export interface CreatorCard { headline: string; disclosure: string; plan: PlanView | null; hasAccess: boolean; canSubscribe: boolean; accessUntil: string | null }

export interface PerformanceLine { sample: number; wins: number; losses: number; pushes: number; voids: number; pending: number; units: number; risked: number; roi: number | null; winRate: number | null; avgClvPct: number | null; clvSample: number }
export interface VerifiedPerformance { all: PerformanceLine; free: PerformanceLine; premium: PerformanceLine; selfReported: { wins: number; losses: number; pushes: number } }

export interface AccountStatus {
  signedIn: boolean; email?: string; emailVerified?: boolean; isAdmin?: boolean; restricted?: string | null;
  features: { payments: PaymentsState; email: boolean; premium: boolean; registration: boolean; policies: { terms: string | null; privacy: string | null; supportEmail: string | null } };
}

export interface PicksQuery { access?: PickAccess; scope?: "all" | "following" | "mine" | "saved"; sport?: OddsSport; market?: string; status?: "pending" | "settled"; sort?: "recent" | "popular"; offset?: number }
export interface PicksPage { picks: Array<PostView>; nextOffset: number | null }
export interface Revision { by: "author" | "admin"; field: "analysis" | "result"; previous: string | null; next: string | null; reason: string | null; at: string }

export type PublishPick =
  | { source: "board"; access: PickAccess; sport: OddsSport; gameId: string; selectionId: string; book: string; american: number; units: number; analysis: string; previewFields: Array<PreviewField>; revealAfterSettlement: boolean }
  | { source: "manual"; sport: OddsSport | "other"; league: string; event: string; player: string; market: string; selection: string; line: number | null; sportsbook: string; american: number; units: number; analysis: string; eventStart: string };

export type DiscoverCategory = "all" | "trending" | "new" | "free" | "premium" | "followed";
export type DiscoverSort = "trending" | "followers" | "picks" | "roi" | "price" | "recent";
export interface DiscoverQuery { category: DiscoverCategory; sort?: DiscoverSort; sport?: OddsSport; market?: PreferredMarket; q?: string; maxPriceCents?: number; offset?: number }
export interface DiscoverCreator {
  userId: number; handle: string; name: string; avatarUrl: string | null; about: string; premium: boolean; priceCents: number | null; followers: number; isFollowing: boolean; isMe: boolean; picks: number; openFreePicks: number; sports: Array<string>; lastPickAt: string | null;
  verified: { sample: number; wins: number; losses: number; pushes: number; units: number; roi: number | null };
}
export interface DiscoverPage { minRankedSample: number; nextOffset: number | null; creators: Array<DiscoverCreator> }

export interface Studio {
  status: "none" | "pending" | "approved" | "rejected" | "suspended"; headline: string; disclosure: string; reviewNote: string;
  requirements: Array<{ label: string; met: boolean }>; eligible: boolean; plan: PlanView | null; payments: PaymentsState; payoutAccount: "none" | "incomplete" | "ready";
  terms: { commissionPercent: number; priceTiersCents: Array<number>; minPriceCents: number; maxPriceCents: number; maxPromoDays: number; minPayoutCents: number; refundPolicy: string };
  metrics: { followers: number; activeSubscribers: number; promotionalAccess: number; monthlyRevenueCents: number; freePicks: number; premiumPicks: number; totalEarningsCents: number; paidOutCents: number; pendingPayoutCents: number; inTransitCents: number };
  performance: VerifiedPerformance; earningsByMonth: Array<{ month: string; cents: number }>; unitsCurve: Array<{ date: string; units: number }>; activity: Array<{ title: string; at: string }>;
}
export interface StudioSubscribers {
  subscriptions: Array<{ handle: string; name: string; status: string; priceCents: number; cancelling: boolean; accessUntil: string | null; since: string }>;
  grants: Array<{ handle: string; name: string; expiresAt: string }>;
}
export interface StudioEarnings {
  earnings: Array<{ id: number; grossCents: number; platformFeeCents: number; creatorCents: number; refundedCents: number; currency: string; dispute: string | null; paidAt: string }>;
  payouts: Array<{ amountCents: number; currency: string; status: string; arrivesAt: string | null; failure: string | null; createdAt: string }>;
}
export interface MySubscriptions {
  payments: PaymentsState; refundPolicy: string;
  subscriptions: Array<{ id: number; handle: string; name: string; avatarUrl: string | null; status: string; priceCents: number; renewsAt: string | null; cancelling: boolean; accessUntil: string | null; hasAccess: boolean }>;
  history: Array<{ id: number; creator: string; amountCents: number; refundedCents: number; currency: string; paidAt: string }>;
  promotional: Array<{ handle: string; name: string; expiresAt: string }>;
}

export type ReportReason = "spam" | "impersonation" | "harassment" | "fraud" | "misleading" | "other";
export interface ReportInput { targetType: "post" | "comment" | "profile"; targetId: number; reason: ReportReason; details: string }

export interface AdminRevenue {
  payments: PaymentsState; grossCents: number; platformCents: number; creatorCents: number; refundedCents: number; processingFeeCents: number; paidOutCents: number; netCents: number; paymentsMissingFees: number; openDisputes: number;
  activeSubscriptions: number; mrrCents: number; cancelled30d: number; cancelling: number; failedPayments30d: number; months: Array<{ month: string; grossCents: number; platformCents: number }>;
}
export interface AdminUser { id: number; name: string; handle: string | null; email: string | null; emailVerified: boolean; role: string; restricted: string | null; joinedAt: string; picks: number; reports: number }
export interface AdminCreator { userId: number; name: string; handle: string; email: string | null; emailVerified: boolean; status: Studio["status"]; headline: string; application: string; disclosure: string; reviewNote: string; appliedAt: string; payoutsEnabled: boolean; subscribers: number; verifiedSample: number; units: number }
export interface AdminReport { id: number; targetType: "post" | "comment" | "profile"; targetId: number; targetUserId: number | null; handle: string | null; reason: ReportReason; details: string; status: string; resolution: string; reporter: string; excerpt: string; createdAt: string }
export interface AdminPick { id: number; handle: string; access: PickAccess; selection: string | null; event: string | null; result: PickResult; source: string | null; selfReported: boolean; removedBy: string | null; createdAt: string }
export interface AdminPayments {
  payments: Array<{ id: number; creator: string; subscriber: string; grossCents: number; platformCents: number; refundedCents: number; dispute: string | null; paidAt: string }>;
  events: Array<{ id: string; type: string; status: string; error: string | null; attempts: number; at: string }>;
}
export interface PlatformSettings { commissionPercent: number; priceTiersCents: Array<number>; minPriceCents: number; maxPriceCents: number; minPayoutCents: number; maxPromoDays: number; pastDueGraceDays: number; refundPolicy: string; eligibility: { minAccountAgeDays: number; minVerifiedPicks: number } }
export interface AuditEntry { id: number; admin: string; action: string; target: string; details: object; at: string }
