import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Crown, Flag, Flame, Share2, UserCheck, UserPlus } from "lucide-react";
import { Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../../lib/api";
import type { PostView } from "../../lib/socialTypes";
import { Avatar, EmptyState, LoadingBlock, Panel, StatTile } from "../stats/StatsUi";
import { QueryError } from "../QueryError";
import { useNavStore } from "../../lib/navStore";
import { cents, day } from "../../lib/marketFormat";
import { quietButton, primaryButton } from "../market/marketUi";
import { ReportDialog } from "../market/ReportDialog";
import { usePremiumOpen } from "../../lib/useAccount";
import { SubscribeDialog } from "../market/SubscribeDialog";
import { VerifiedRecord } from "../market/VerifiedRecord";
import { PickCard } from "./PickCard";
import { PlatformIcon } from "./PlatformIcon";
import { PLATFORM_LABELS } from "./SocialLinksEditor";
import { BadgeIcon, LevelPill, ratio, units, XpBar } from "./socialUi";

/** Public profile: record from shared picks, followers, badges, favorites, tail/fade results and recent picks. */
export function ProfileView({ handle, onBack, onProfile, onTail }: { handle: string; onBack?: () => void; onProfile: (handle: string) => void; onTail?: (post: PostView) => void }) {
  const queryClient = useQueryClient();
  const go = useNavStore((state) => state.go);
  const premiumOpen = usePremiumOpen();
  const [busy, setBusy] = useState(false);
  const [followError, setFollowError] = useState("");
  const [dialog, setDialog] = useState<"report" | "subscribe" | null>(null);
  const [shared, setShared] = useState("");
  const [justSubscribed] = useState(() => new URLSearchParams(window.location.search).has("subscribed"));
  const query = useQuery({ queryKey: ["profile", handle], queryFn: () => api.publicProfile(handle),
    // Stripe can send the buyer back a moment before it tells the API about the payment.
    refetchInterval: (state) => (justSubscribed && state.state.data?.creator?.hasAccess === false && state.state.dataUpdateCount < 15 ? 2000 : false) });
  const profile = query.data;
  const back = onBack && <button type="button" onClick={onBack} className="flex items-center gap-1.5 text-xs text-muted hover:text-foreground"><ArrowLeft size={14} className="rtl:-scale-x-100" />Back to my profile</button>;
  async function toggleFollow() {
    if (!profile) { return; }
    setFollowError("");
    setBusy(true);
    try {
      const result = await api.follow(profile.handle, !profile.isFollowing);
      queryClient.setQueryData<typeof profile>(["profile", handle], (current) => current ? { ...current, isFollowing: result.following } : current);
      await queryClient.invalidateQueries({ queryKey: ["profile", handle] });
      await queryClient.invalidateQueries({ queryKey: ["feed"] });
    } catch {
      setFollowError(profile.isFollowing ? "Couldn’t unfollow this bettor. Try again." : "Couldn’t follow this bettor. Try again.");
    } finally {
      setBusy(false);
    }
  }
  async function share() {
    const url = `${window.location.origin}/u/${handle}`;
    try {
      if (navigator.share) { await navigator.share({ title: `${profile?.name} on SharpStats Pro`, url }); }
      else { await navigator.clipboard.writeText(url); setShared("Profile link copied."); }
    } catch (error) { if (!(error instanceof DOMException && error.name === "AbortError")) { setShared(`Copy this link: ${url}`); } }
  }
  if (query.isLoading) { return <LoadingBlock label="Loading profile…" />; }
  if (!profile) { return <div className="space-y-4">{back}<QueryError message="Couldn’t open this profile. It may be private or unavailable." onRetry={() => void query.refetch()} /></div>; }
  const r = profile.record;
  const { creator, published } = profile;
  return (
    <div className="space-y-4">
      {back}
      <div className="rounded-2xl border border-line bg-panel p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <Avatar src={profile.avatarUrl} name={profile.name} size={64} />
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <h3 className="font-display text-xl font-extrabold">{profile.name}</h3>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">@{profile.handle} <LevelPill level={profile.level} rank={profile.rank} />{profile.streak.days > 1 && <span className="inline-flex items-center gap-0.5 text-caution"><Flame size={12} />{profile.streak.days}d</span>}</p>
              <p className="mt-1.5 text-[11px] text-muted"><span className="font-semibold text-foreground">{profile.followers}</span> followers · <span className="font-semibold text-foreground">{profile.following}</span> following · joined {new Date(profile.joinedAt).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
          {!profile.isMe && (
            <button type="button" onClick={() => void toggleFollow()} aria-busy={busy} disabled={busy} className={`flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold disabled:opacity-60 ${profile.isFollowing ? "border border-line text-foreground" : "bg-accent-solid text-on-accent"}`}>
              {profile.isFollowing ? <><UserCheck size={14} />{busy ? "Unfollowing…" : "Unfollow"}</> : <><UserPlus size={14} />{busy ? "Following…" : "Follow"}</>}
            </button>
          )}
          {premiumOpen && creator?.plan && !profile.isMe && !creator.hasAccess && <button type="button" onClick={() => setDialog("subscribe")} className={primaryButton}><Crown size={14} />Subscribe {cents(creator.plan.priceCents, creator.plan.currency)}/mo</button>}
          <button type="button" onClick={() => void share()} className={quietButton}><Share2 size={14} />Share</button>
          {!profile.isMe && <button type="button" onClick={() => setDialog("report")} aria-label="Report profile" title="Report profile" className={quietButton}><Flag size={14} /></button>}
          </div>
        </div>
        <div role="status">{shared && <p className="mt-3 text-xs text-secondary">{shared}</p>}{justSubscribed && creator && !profile.isMe && <p className="mt-3 rounded-lg border border-accent-border bg-accent-subtle px-3 py-2 text-xs">{creator.hasAccess ? "You’re subscribed. Premium picks are open." : "Waiting for Stripe to confirm your payment…"}</p>}</div>
        {followError && <p role="alert" className="mt-3 text-xs text-danger">{followError}</p>}
        {premiumOpen && creator && <div className="mt-4 rounded-xl border border-accent-border bg-accent-subtle p-3"><p className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-accent"><Crown size={12} />PREMIUM CREATOR{creator.hasAccess && !profile.isMe && ` · YOU HAVE ACCESS${creator.accessUntil ? ` UNTIL ${day(creator.accessUntil).toUpperCase()}` : ""}`}</p><p className="mt-1 text-xs font-semibold wrap-anywhere">{creator.headline}</p>{creator.disclosure && <p className="mt-1 text-[11px] text-muted wrap-anywhere">Disclosure: {creator.disclosure}</p>}</div>}
        {profile.bio && <p className="mt-3 text-[13px] leading-relaxed wrap-anywhere text-secondary" dir="auto">{profile.bio}</p>}
        {profile.favoriteSports.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{profile.favoriteSports.map((sport) => <span key={sport} className="rounded-md bg-surface-muted px-2 py-0.5 text-[10px] font-bold text-secondary">{sport.toUpperCase()}</span>)}</div>}
        {profile.preferredMarkets.length > 0 && <p className="mt-3 text-[11px] text-muted">Prefers {profile.preferredMarkets.map((market) => market.replace("_", " ")).join(", ")}</p>}
        {profile.socialLinks.length > 0 && <div className="mt-3"><div className="flex flex-wrap gap-1.5">{profile.socialLinks.map((link) => link.url ? <a key={link.platform} href={link.url} target="_blank" rel="noopener noreferrer nofollow ugc" aria-label={`${PLATFORM_LABELS[link.platform]} (opens in a new tab)`} title={PLATFORM_LABELS[link.platform]} className="grid size-9 place-items-center rounded-lg border border-line text-secondary hover:text-accent"><PlatformIcon platform={link.platform} size={15} /></a>
          : <span key={link.platform} className="flex min-h-9 items-center gap-1.5 rounded-lg border border-line px-2.5 text-[11px] text-secondary"><PlatformIcon platform={link.platform} />{link.username}</span>)}</div><p className="mt-1.5 text-[10px] text-muted">Links added by the user. Ownership isn&apos;t verified.</p></div>}
        {profile.isMe && <div className="mt-4"><XpBar current={profile.xp.current} next={profile.xp.next} level={profile.level} /></div>}
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <StatTile label="Record (W-L-P)" value={`${r.wins}-${r.losses}-${r.pushes}`} sub={`${r.pending} pending · ${r.verified} verified`} />
        <StatTile label="Units won" value={units(r.units)} highlight={r.units > 0} sub={`${r.risked}u risked`} />
        <StatTile label="ROI" value={ratio(r.roi)} />
        <StatTile label="Win %" value={ratio(r.winRate)} sub={`${r.settled} settled picks`} />
      </div>
      <Panel title="Verified record" subtitle={`${published.total} published pick${published.total === 1 ? "" : "s"}: ${published.free} free, ${published.premium} premium`}><VerifiedRecord performance={profile.verified} /></Panel>
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Performance" subtitle="Cumulative units from shared picks">
          {profile.performance.length > 1 ? (
            <div className="h-[180px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart accessibilityLayer title="Cumulative units from shared picks" desc="Use the arrow keys to read each result." data={profile.performance} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
                  <XAxis dataKey="date" hide />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--color-muted)", fontSize: 10 }} />
                  <ReferenceLine y={0} stroke="var(--color-chart-reference)" strokeDasharray="4 4" />
                  <Tooltip isAnimationActive={false} contentStyle={{ background: "var(--color-panel)", border: "1px solid var(--color-line)", borderRadius: 12, color: "var(--color-foreground)", fontSize: 12 }} formatter={(value: number) => [units(value), "Units"]} labelFormatter={(_, payload) => {
                    const point: unknown = payload?.[0]?.payload;
                    if (typeof point !== "object" || point === null || !("date" in point) || typeof point.date !== "string" || !point.date) { return ""; }
                    return new Date(point.date).toLocaleDateString();
                  }} />
                  <Line type="monotone" dataKey="units" stroke="var(--color-chart-primary)" strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : <EmptyState>The chart starts after two settled picks.</EmptyState>}
          {profile.bySport.length > 1 && <div className="mt-3 flex flex-wrap gap-2">{profile.bySport.map((item) => <span key={item.sport} className="rounded-lg border border-line px-2 py-1 text-[10px] text-muted">{item.sport}: <span className="text-foreground">{item.record.wins}-{item.record.losses}</span> · {units(item.record.units)}</span>)}</div>}
        </Panel>
        <Panel title="Badges & tail/fade">
          {profile.badges.length ? <div className="flex flex-wrap gap-1.5">{profile.badges.map((badge) => <span key={badge.key} title={`Earned ${new Date(badge.earnedAt).toLocaleDateString()}`} className="inline-flex items-center gap-1 rounded-lg bg-accent-subtle px-2 py-1 text-[10px] font-semibold text-accent"><BadgeIcon icon={badge.icon} size={11} />{badge.name}</span>)}</div> : <p className="text-[11px] text-muted">No badges yet.</p>}
          <div className="mt-4 grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl border border-line p-2.5"><p className="text-[9px] uppercase tracking-wider text-muted">Tailed</p><p className="text-sm font-bold text-foreground">{profile.tailFade.tails}×</p><p className={`text-[10px] ${profile.tailFade.tailNetUnits >= 0 ? "text-accent" : "text-danger"}`}>Tailers {units(profile.tailFade.tailNetUnits)}</p></div>
            <div className="rounded-xl border border-line p-2.5"><p className="text-[9px] uppercase tracking-wider text-muted">Faded</p><p className="text-sm font-bold text-foreground">{profile.tailFade.fades}×</p><p className={`text-[10px] ${profile.tailFade.fadeNetUnits >= 0 ? "text-accent" : "text-danger"}`}>Faders {units(profile.tailFade.fadeNetUnits)}</p></div>
          </div>
          {(profile.favorites.teams.length > 0 || profile.favorites.players.length > 0 || profile.favorites.sportsbooks.length > 0) && (
            <div className="mt-4 space-y-2">
              <p className="text-[9px] font-bold tracking-wider text-muted">FOLLOWS</p>
              <div className="flex flex-wrap gap-1.5">{[...profile.favorites.teams, ...profile.favorites.players].slice(0, 12).map((item) => <span key={`${item.league}-${item.id}`} className="flex items-center gap-1 rounded-lg border border-line py-0.5 pl-0.5 pr-2 text-[10px] text-secondary"><Avatar src={item.imageUrl} name={item.name} size={18} />{item.name}</span>)}{profile.favorites.sportsbooks.map((book) => <span key={book} className="rounded-lg border border-line px-2 py-0.5 text-[10px] text-secondary">{book}</span>)}</div>
            </div>
          )}
        </Panel>
      </div>
      <div className="space-y-3">
        <p className="text-sm font-semibold">Recent picks</p>
        {profile.recentPicks.length ? profile.recentPicks.map((post) => <PickCard key={post.id} post={post} onProfile={onProfile} onTail={onTail} onChanged={() => void queryClient.invalidateQueries({ queryKey: ["profile", handle] })} />) : <div className="rounded-2xl border border-line bg-panel"><EmptyState>No shared picks yet.{profile.isMe && <> Share a pending bet from <button type="button" onClick={() => go("Make A Bet")} className="font-semibold text-accent underline">Make A Bet</button>.</>}</EmptyState></div>}
      </div>
      {dialog === "report" && <ReportDialog target={{ targetType: "profile", targetId: profile.userId }} subject={`@${profile.handle}`} onClose={() => setDialog(null)} />}
      {dialog === "subscribe" && <SubscribeDialog handle={profile.handle} name={profile.name} onClose={() => setDialog(null)} />}
    </div>
  );
}
