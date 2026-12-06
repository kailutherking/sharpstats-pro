import { useRefreshInterval } from "../../lib/autoRefresh";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, HeartPulse, Newspaper, Trophy, TrendingUp } from "lucide-react";
import { api } from "../../lib/api";
import type { FeedEventView, FeedFilter, FeedItem, NewsItem, PostView, Visibility } from "../../lib/socialTypes";
import { EmptyState, inputClass, LoadingBlock, Segmented } from "../stats/StatsUi";
import { QueryError } from "../QueryError";
import { useNavStore } from "../../lib/navStore";
import { PickCard } from "./PickCard";
import { ago, UserChip } from "./socialUi";

const FILTERS: Array<{ value: FeedFilter; label: string }> = [
  { value: "all", label: "All" }, { value: "picks", label: "Picks" }, { value: "wins", label: "Big wins" },
  { value: "injuries", label: "Injury news" }, { value: "market", label: "Line moves" }, { value: "news", label: "Headlines" },
];

const EVENT_META: Record<string, { icon: typeof Activity; tone: string; label: string }> = {
  big_win: { icon: Trophy, tone: "text-accent", label: "BIG WIN" },
  achievement: { icon: Trophy, tone: "text-warning", label: "BADGE" },
  injury: { icon: HeartPulse, tone: "text-danger", label: "INJURY" },
  market: { icon: TrendingUp, tone: "text-info", label: "LINE MOVE" },
};

function EventCard({ event, onProfile }: { event: FeedEventView; onProfile?: (handle: string) => void }) {
  const meta = EVENT_META[event.type] ?? { icon: Activity, tone: "text-muted", label: event.type.toUpperCase() };
  const Icon = meta.icon;
  return (
    <div className="flex gap-3 rounded-2xl border border-line bg-panel p-4">
      <span className={`mt-0.5 shrink-0 ${meta.tone}`}><Icon size={16} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-[9px] font-bold tracking-wider text-muted">{meta.label}{event.league ? ` · ${event.league.toUpperCase()}` : ""} · {ago(event.createdAt)}</p>
        {event.actor ? (
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs"><UserChip name={event.actor.name} handle={event.actor.handle} avatarUrl={event.actor.avatarUrl} onOpen={onProfile} size={22} /><span className="text-secondary">{event.title}</span></div>
        ) : <p className="mt-1 text-xs font-semibold text-foreground">{event.title}</p>}
        {event.body && <p className="mt-1 text-[11px] leading-relaxed text-muted">{event.body}</p>}
      </div>
    </div>
  );
}

function NewsCard({ news }: { news: NewsItem }) {
  return (
    <a href={news.link ?? undefined} target="_blank" rel="noreferrer" className="flex gap-3 rounded-2xl border border-line bg-panel p-4 hover:border-accent-border">
      <span className="mt-0.5 shrink-0 text-secondary"><Newspaper size={16} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-[9px] font-bold tracking-wider text-muted">{news.category === "trade" ? "TRADE / SIGNING" : "NEWS"} · {news.league.toUpperCase()} · {ago(news.published)}</p>
        <p className="mt-1 text-xs font-semibold text-foreground">{news.headline}</p>
        {news.description && <p className="mt-1 text-xs leading-relaxed wrap-anywhere text-muted">{news.description}</p>}
      </div>
      {news.image && <img src={news.image} alt="" loading="lazy" className="content-image hidden h-16 w-24 shrink-0 rounded-lg object-cover sm:block" />}
    </a>
  );
}

export function FeedItemView({ item, onProfile, onTail }: { item: FeedItem; onProfile?: (handle: string) => void; onTail?: (post: PostView) => void }) {
  if (item.kind === "post") { return <PickCard post={item.post} onProfile={onProfile} onTail={onTail} />; }
  if (item.kind === "event") { return <EventCard event={item.event} onProfile={onProfile} />; }
  return <NewsCard news={item.news} />;
}

/** Home feed: picks from people you follow (or everyone), big wins, injury news, line moves and headlines. */
export function ActivityFeed({ compact = false, onProfile, onTail, onMore }: { compact?: boolean; onProfile?: (handle: string) => void; onTail?: (post: PostView) => void; onMore?: () => void }) {
  const queryClient = useQueryClient();
  const go = useNavStore((state) => state.go);
  const [scope, setScope] = useState<"following" | "all">("all");
  const [filter, setFilter] = useState<FeedFilter>("all");
  const composer = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("public");
  const [error, setError] = useState("");
  const [postingAudience, setPostingAudience] = useState<Visibility | null>(null);
  const posting = postingAudience !== null;
  const [posted, setPosted] = useState("");
  const profile = useQuery({ queryKey: ["social-me"], queryFn: api.socialMe, enabled: !compact });
  const profilePublic = profile.data?.isPublic;
  const privateOnly = profilePublic !== true;
  const audience = postingAudience ?? (privateOnly ? "private" : visibility);
  const feed = useQuery({ queryKey: ["feed", scope, filter], queryFn: () => api.feed(scope, filter), refetchInterval: useRefreshInterval(60_000) });
  const items = feed.data?.items ?? [];
  async function post(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim() || posting) { return; }
    setError("");
    setVisibility(audience);
    setPostingAudience(audience);
    setPosted("");
    try {
      const { post: result } = await api.createPost(draft.trim(), audience);
      setDraft((current) => current === draft ? "" : current);
      setPosted(result.visibility === "private" ? "Post saved. Only you can see it." : "Post published.");
      await queryClient.invalidateQueries({ queryKey: ["feed"] });
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : "Couldn’t publish your post. Try again.");
    } finally { setPostingAudience(null); }
  }
  const unavailable = feed.isError && !feed.data;
  const retry = <QueryError message="Couldn’t load community activity." onRetry={() => void feed.refetch()} />;
  if (compact) {
    return (
      <div className="space-y-2.5">
        {feed.isLoading ? <LoadingBlock label="Loading activity…" /> : unavailable ? retry : items.length ? items.slice(0, 5).map((item) => <FeedItemView key={`${item.kind}-${item.kind === "post" ? item.post.id : item.kind === "event" ? item.event.id : item.news.id}`} item={item} onProfile={onProfile} onTail={onTail} />) : <EmptyState>No activity yet. Open the community feed to write a post.</EmptyState>}
        {onMore && <button type="button" onClick={onMore} className="w-full rounded-lg border border-line py-2.5 text-xs font-semibold text-accent hover:bg-surface-hover">Open community feed</button>}
      </div>
    );
  }
  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented label="Feed scope" value={scope} onChange={setScope} options={[{ value: "all", label: "Everyone" }, { value: "following", label: "Following" }]} />
        <div className="flex flex-wrap gap-1">{FILTERS.map((item) => <button key={item.value} type="button" onClick={() => setFilter(item.value)} aria-pressed={filter === item.value} className={`rounded-lg border px-2.5 py-1.5 text-xs ${filter === item.value ? "border-selection-edge bg-accent-subtle text-accent" : "border-line text-muted hover:text-foreground"}`}>{item.label}</button>)}</div>
      </div>
      <form onSubmit={(event) => void post(event)} className="rounded-2xl border border-line bg-panel p-3">
        <label className="block text-xs font-semibold">New post
          <textarea ref={composer} value={draft} onChange={(event) => {
            if (privateOnly) { setVisibility("private"); }
            setDraft(event.target.value);
          }} maxLength={500} rows={2} className={`${inputClass} mt-2 w-full resize-none`} />
        </label>
        <p className="mt-1 text-xs text-muted">To share a pending bet as a pick, open <button type="button" onClick={() => go("Make A Bet")} className="font-semibold text-accent underline">Make A Bet</button>.</p>
        <div className="mt-2 flex items-center justify-between gap-2">
          <select aria-label="Visibility" disabled={privateOnly || posting} value={audience} onChange={(event) => setVisibility(event.target.value as Visibility)} className={inputClass}><option value="public">Public</option><option value="followers">Followers</option><option value="private">Only me</option></select>
          <button type="submit" aria-busy={posting} aria-disabled={posting || !draft.trim()} className="rounded-lg bg-accent-solid px-4 py-2 text-xs font-bold text-on-accent aria-disabled:opacity-50">{audience === "private" ? (posting ? "Saving…" : "Save privately") : posting ? "Posting…" : "Publish post"}</button>
        </div>
        <div role="status">
          {profilePublic === false && audience === "private" && <p className="mt-2 text-xs text-muted">Your profile is private. Only you can see posts you publish.</p>}
          {profilePublic === undefined && <p className="mt-2 text-xs text-muted">{profile.isFetching ? "Checking profile visibility. You can save this post for yourself." : "Couldn’t load profile visibility. You can save this post for yourself."}</p>}
        </div>
        {profilePublic === undefined && !profile.isFetching && <button type="button" onClick={() => { composer.current?.focus(); void profile.refetch(); }} className="mt-1 rounded-sm text-xs font-semibold text-accent underline">Retry profile check</button>}
        <div role="status">{posted && <p className="mt-1 text-xs text-muted">{posted}</p>}</div>
        {error && <p role="alert" className="mt-1 text-xs text-danger">{error}</p>}
      </form>
      {feed.isLoading ? <LoadingBlock label="Loading feed…" /> : unavailable ? retry : items.length ? items.map((item) => <FeedItemView key={`${item.kind}-${item.kind === "post" ? item.post.id : item.kind === "event" ? item.event.id : item.news.id}`} item={item} onProfile={onProfile} onTail={onTail} />)
        : <div className="rounded-2xl border border-line bg-panel"><EmptyState>{filter !== "all"
          ? <span>No activity in {FILTERS.find((item) => item.value === filter)?.label}. <button type="button" onClick={() => setFilter("all")} className="font-semibold text-accent underline">Show all activity</button></span>
          : scope === "following" ? "Follow bettors, teams and players to fill this feed." : "No community activity yet. Write a post to start the conversation."}</EmptyState></div>}
    </div>
  );
}
