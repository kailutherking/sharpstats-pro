import { useInfiniteQuery } from "@tanstack/react-query";
import { BadgeCheck, Crown } from "lucide-react";
import { api } from "../../lib/api";
import { cents } from "../../lib/marketFormat";
import type { DiscoverCreator, DiscoverQuery } from "../../lib/marketTypes";
import { usePremiumOpen } from "../../lib/useAccount";
import { QueryError } from "../QueryError";
import { ago, ratio, units, UserChip } from "../social/socialUi";
import { EmptyState, LoadingBlock } from "../stats/StatsUi";
import { FollowButton } from "./FollowButton";
import { quietButton } from "./marketUi";

function CreatorTile({ creator, minSample, compact, onProfile }: { creator: DiscoverCreator; minSample: number; compact: boolean; onProfile: (handle: string) => void }) {
  const { verified } = creator;
  const premiumOpen = usePremiumOpen();
  return <article className="flex min-w-0 flex-col rounded-2xl border border-line bg-panel p-4">
    <div className="flex items-start justify-between gap-3">
      <UserChip name={creator.name} handle={creator.handle} avatarUrl={creator.avatarUrl} onOpen={onProfile} size={compact ? 32 : 42} />
      {creator.isMe ? <span className="text-[10px] text-muted">You</span> : <FollowButton handle={creator.handle} name={creator.name} following={creator.isFollowing} />}
    </div>
    {premiumOpen && creator.premium && <p className="mt-3 inline-flex items-center gap-1 self-start rounded-md bg-accent-subtle px-1.5 py-0.5 text-[10px] font-bold text-accent"><Crown size={11} />PREMIUM{creator.priceCents !== null && ` · ${cents(creator.priceCents)}/mo`}</p>}
    {!compact && creator.about && <p dir="auto" className="mt-3 line-clamp-2 text-xs leading-relaxed text-secondary wrap-anywhere">{creator.about}</p>}
    <div className="mt-3 rounded-xl border border-line bg-surface-inset p-3">
      <p className="flex items-center gap-1 text-[10px] font-bold tracking-wider text-info"><BadgeCheck size={11} />VERIFIED RECORD</p>
      {verified.sample ? <><p className="mt-1 text-xs font-semibold tabular-nums">{verified.wins}-{verified.losses}-{verified.pushes} · {units(verified.units)} · ROI {ratio(verified.roi)}</p>
        <p className="mt-0.5 text-[10px] text-muted">{verified.sample} settled pick{verified.sample === 1 ? "" : "s"}{verified.sample < minSample ? ": too few to judge" : ""}</p></> : <p className="mt-1 text-[11px] text-muted">No verified results yet</p>}
    </div>
    <p className="mt-3 text-[11px] text-muted">{creator.followers} follower{creator.followers === 1 ? "" : "s"} · {creator.picks} pick{creator.picks === 1 ? "" : "s"}{creator.openFreePicks ? ` · ${creator.openFreePicks} free now` : ""}{!compact && creator.sports.length ? ` · ${creator.sports.join(", ")}` : ""}{creator.lastPickAt ? ` · last pick ${ago(creator.lastPickAt)}` : ""}</p>
  </article>;
}

export function CreatorGrid({ query, limit, compact = false, onProfile }: { query: DiscoverQuery; limit?: number; compact?: boolean; onProfile: (handle: string) => void }) {
  const list = useInfiniteQuery({ queryKey: ["creators", query], queryFn: ({ pageParam }) => api.discoverCreators({ ...query, offset: pageParam }), initialPageParam: 0, getNextPageParam: (page) => page.nextOffset });
  const all = (list.data?.pages ?? []).flatMap((page) => page.creators);
  const creators = limit ? all.slice(0, limit) : all;
  const minSample = list.data?.pages[0]?.minRankedSample ?? 0;
  if (list.isPending) { return <LoadingBlock label="Loading creators…" />; }
  if (!creators.length) { return list.isError ? <QueryError message="Couldn’t load creators." onRetry={() => void list.refetch()} /> : <div className="rounded-2xl border border-line bg-panel"><EmptyState>No creators here yet.</EmptyState></div>; }
  return <div className="space-y-3">
    <div className={`grid gap-3 ${compact ? "" : "sm:grid-cols-2 xl:grid-cols-3"}`}>{creators.map((creator) => <CreatorTile key={creator.userId} creator={creator} minSample={minSample} compact={compact} onProfile={onProfile} />)}</div>
    {!limit && list.hasNextPage && <button type="button" onClick={() => void list.fetchNextPage()} disabled={list.isFetchingNextPage} className={`${quietButton} w-full`}>{list.isFetchingNextPage ? "Loading…" : "Show more creators"}</button>}
  </div>;
}
